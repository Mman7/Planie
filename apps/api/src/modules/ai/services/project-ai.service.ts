import {
  isProjectArchived,
  type Priority,
  type ProjectStatus,
  type TaskStatus,
} from "@repo/shared";
import type { Database } from "@repo/database";
import {
  AppError,
  ConfigurationError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ProviderAuthenticationError,
  ProviderRequestError,
  RateLimitError,
} from "../../../lib/errors";
import { AIProviderError, type AIProvider } from "../types/ai.types";
import {
  transformedProjectGeminiSchema,
  transformedProjectSchema,
  type TransformationIntent,
  type RecommendedPromptId,
  type OperationType,
  type TransformedProject,
} from "../schemas/project-ai.schema";
import { buildProjectTransformationPrompt } from "../prompts/project-transformation.prompt";
import { createProjectAiRepository } from "../repositories/project-ai.repository";
import { saveProposalResponse } from "./project-ai.proposal";
import { validateTransformedProject } from "./project-ai.validation";
import {
  loadProjectSnapshot,
  type ProjectSnapshot,
} from "../../planning/project-snapshot.repository";
import { createProjectContext, type AIProjectContext } from "./project-context.service";
import {
  isOperationAllowedByRecommendedPrompt,
  resolveOperationPolicy,
  resolveTransformationIntent,
  type OperationPolicy,
} from "./project-ai.behavior";
import { resolveTargets } from "./target-resolution.service";
import { classifyTransformationError } from "../transformation-error";
const PROPOSAL_NOT_FOUND = "Proposal not found or expired";
const NOT_FOUND = "Project not found";

export function isSplitRequest(instruction: string): boolean {
  return /\b(split|break\s*down|decompose|smaller|granular|granularity)\b|\bbreak\b(?:\s+\w+){0,4}\s+into\b/i.test(
    instruction,
  );
}

export function isPhaseSplitRequest(instruction: string): boolean {
  return /\b(split|break\s*down|decompose|smaller|granular|granularity)\b[^.\n]*(phase|phases)/i.test(
    instruction,
  );
}

function restoreMissingTasks(
  original: AIProjectContext,
  proposal: TransformedProject,
): TransformedProject {
  const proposedIds = new Set(proposal.tasks.flatMap((task) => (task.id ? [task.id] : [])));
  const missingOriginalTasks = original.tasks
    .filter((task) => !proposedIds.has(task.id))
    .map((task) => ({
      id: task.id,
      ref: null,
      phaseId: task.phaseId,
      phaseRef: null,
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
      estimatedMinutes: task.estimatedMinutes,
      startDate: task.startDate,
      dueDate: task.dueDate,
      dependencies: task.dependencies,
    }));
  if (missingOriginalTasks.length === 0) return proposal;
  return { ...proposal, tasks: [...proposal.tasks, ...missingOriginalTasks] };
}

function normalizeMappedSplitTasks(
  original: AIProjectContext,
  proposal: TransformedProject,
  mappings: NonNullable<TransformationIntent["operations"][number]["replacementMappings"]>,
): TransformedProject {
  let tasks = [...proposal.tasks];
  const replacementOriginalIds = new Set(mappings.map((mapping) => mapping.originalTaskId));
  const proposedTaskIds = new Set(tasks.flatMap((task) => (task.id ? [task.id] : [])));
  const omittedUntouchedTasks = original.tasks
    .filter((task) => !replacementOriginalIds.has(task.id) && !proposedTaskIds.has(task.id))
    .map((task) => ({
      id: task.id,
      ref: null,
      phaseId: task.phaseId,
      phaseRef: null,
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
      estimatedMinutes: task.estimatedMinutes,
      startDate: task.startDate,
      dueDate: task.dueDate,
      dependencies: task.dependencies,
    }));
  tasks.push(...omittedUntouchedTasks);
  const finalReplacementByOriginal = new Map(
    mappings.map((mapping) => [
      mapping.originalTaskId,
      mapping.dependencyMapping.finalReplacementRef,
    ]),
  );
  for (const mapping of mappings) {
    const originalTask = original.tasks.find((task) => task.id === mapping.originalTaskId);
    const firstRef = mapping.dependencyMapping.firstReplacementRef;
    const finalRef = mapping.dependencyMapping.finalReplacementRef;
    const expectedOutgoing = original.tasks
      .filter((task) => task.dependencies.includes(mapping.originalTaskId))
      .map((task) => task.id)
      .sort();
    const incomingMatches =
      originalTask &&
      JSON.stringify([...mapping.dependencyMapping.incoming].sort()) ===
        JSON.stringify([...originalTask.dependencies].sort());
    const outgoingMatches =
      JSON.stringify([...mapping.dependencyMapping.outgoing].sort()) ===
      JSON.stringify(expectedOutgoing);
    const refsValid =
      mapping.replacementTaskRefs[0] === firstRef &&
      mapping.replacementTaskRefs.at(-1) === finalRef &&
      mapping.replacementTaskRefs.every((ref) =>
        tasks.some((task) => task.id === null && task.ref === ref),
      );
    if (!originalTask || !incomingMatches || !outgoingMatches || !refsValid) {
      throw new ConflictError(
        "INVALID_SPLIT_REPLACEMENT",
        `Task replacement mapping for ${mapping.originalTaskId} is invalid.`,
      );
    }
    tasks = tasks
      .filter((task) => task.id !== mapping.originalTaskId)
      .map((task) =>
        task.ref === firstRef
          ? {
              ...task,
              dependencies: [...new Set([...task.dependencies, ...originalTask.dependencies])],
            }
          : task,
      );
  }
  tasks = tasks.map((task) => ({
    ...task,
    dependencies: [
      ...new Set(task.dependencies.map((id) => finalReplacementByOriginal.get(id) ?? id)),
    ],
  }));
  return { ...proposal, tasks };
}

export function normalizeSplitTaskReplacements(
  original: AIProjectContext,
  proposal: TransformedProject,
  instruction: string,
  intent?: TransformationIntent,
): TransformedProject {
  if (!isSplitRequest(instruction)) return proposal;
  if (isPhaseSplitRequest(instruction)) return restoreMissingTasks(original, proposal);
  const mappings =
    intent?.operations
      .filter((operation) => operation.operation === "SPLIT_REPLACE")
      .flatMap((operation) => operation.replacementMappings ?? []) ?? [];
  if (mappings.length > 0) return normalizeMappedSplitTasks(original, proposal, mappings);

  const originalTasks = new Map(original.tasks.map((task) => [task.id, task]));
  const explicitReplace = /\b(replace|replace the original|replace it)\b/i.test(instruction);
  if (!explicitReplace) return restoreMissingTasks(original, proposal);

  const tasks = proposal.tasks.map((task, index) => {
    if (!task.id) return task;
    const originalTask = originalTasks.get(task.id);
    if (!originalTask || originalTask.title === task.title) return task;
    return {
      ...task,
      id: null,
      ref: `split-${task.id}-${String(index + 1)}`,
    };
  });
  return { ...proposal, tasks };
}

export interface PreparedProposal {
  result: TransformedProject;
  intent: TransformationIntent;
  policy: OperationPolicy;
}

function restoreProtectedOrganizePhaseFields(
  original: AIProjectContext,
  proposal: TransformedProject,
  recommendedPromptId: RecommendedPromptId | undefined,
): TransformedProject {
  if (recommendedPromptId !== "organize-phases") return proposal;
  const originalPhases = new Map(original.phases.map((phase) => [phase.id, phase]));
  return {
    ...proposal,
    phases: proposal.phases.map((phase) => {
      if (!phase.id) return phase;
      const before = originalPhases.get(phase.id);
      if (!before) return phase;
      return {
        ...phase,
        startDate: before.startDate,
        dueDate: before.dueDate,
        isOnHold: before.isOnHold,
      };
    }),
  };
}

interface StoredProposal {
  proposed: TransformedProject;
  policy: OperationPolicy | null;
}

function validateSplitReplacementIntent(input: {
  intent: TransformationIntent;
  result: TransformedProject;
  original: AIProjectContext;
  instruction: string;
  recommendedPromptId?: RecommendedPromptId;
}): void {
  const { intent, result, original, instruction, recommendedPromptId } = input;
  const projectWide =
    recommendedPromptId === "break-down-tasks" ||
    /\b(all|every|entire project|project-wide|across the project)\b/i.test(instruction);
  const literalTaskIds = original.tasks
    .map((task) => task.id)
    .filter((id) => instruction.toLowerCase().includes(id.toLowerCase()));
  const targetResolution = resolveTargets(original, instruction, "TASK", literalTaskIds);
  let authorizedIds: string[] = [];
  if (projectWide) authorizedIds = original.tasks.map((task) => task.id);
  else if (targetResolution.status === "RESOLVED") authorizedIds = targetResolution.ids;
  const authorizedTargets = new Set(authorizedIds);
  for (const operation of intent.operations.filter((item) => item.operation === "SPLIT_REPLACE")) {
    validateSplitOperation(operation, instruction, result, authorizedTargets);
  }
}

function validateSplitOperation(
  operation: TransformationIntent["operations"][number],
  instruction: string,
  result: TransformedProject,
  authorizedTargets: Set<string>,
): void {
  if (!isSplitRequest(instruction) || isPhaseSplitRequest(instruction)) {
    throw new ConflictError(
      "SPLIT_REPLACEMENT_NOT_REQUESTED",
      "The instruction does not request replacement-based task splitting.",
    );
  }
  const mappings = operation.replacementMappings ?? [];
  const originalIds = mappings.map((mapping) => mapping.originalTaskId);
  if (mappings.length === 0 || new Set(originalIds).size !== mappings.length) {
    throw new ConflictError(
      "INVALID_SPLIT_REPLACEMENT",
      "A task split must include one unique original-to-replacement mapping per original task.",
    );
  }
  for (const mapping of mappings) {
    if (!isValidSplitReplacementMapping(operation, mapping, result, authorizedTargets)) {
      throw new ConflictError(
        "INVALID_SPLIT_REPLACEMENT",
        `Task replacement mapping for ${mapping.originalTaskId} does not match the proposed tasks.`,
      );
    }
  }
}

function isValidSplitReplacementMapping(
  operation: TransformationIntent["operations"][number],
  mapping: NonNullable<TransformationIntent["operations"][number]["replacementMappings"]>[number],
  result: TransformedProject,
  authorizedTargets: Set<string>,
): boolean {
  const refs = mapping.replacementTaskRefs;
  return (
    operation.target.ids.includes(mapping.originalTaskId) &&
    operation.target.entityType === "TASK" &&
    authorizedTargets.has(mapping.originalTaskId) &&
    operation.explicitlyAuthorizedDeletions.includes(mapping.originalTaskId) &&
    !result.tasks.some((task) => task.id === mapping.originalTaskId) &&
    new Set(refs).size === refs.length &&
    refs.every((ref) => result.tasks.some((task) => task.id === null && task.ref === ref))
  );
}

export function prepareProposal(input: {
  original: AIProjectContext;
  providerResult: TransformedProject;
  instruction: string;
  aiIntent: TransformationIntent | undefined;
  recommendedPromptId?: RecommendedPromptId;
}): PreparedProposal {
  const { original, providerResult, instruction, aiIntent, recommendedPromptId } = input;
  const effectivePromptId = recommendedPromptId ?? inferSemanticRecommendedPrompt(instruction);
  const intent = resolveTransformationIntent(instruction, aiIntent, original);
  validateOperationPlanMatchesInstruction(intent, instruction, effectivePromptId);
  validateRecommendedPromptOperations(effectivePromptId, intent);
  const result = restoreProtectedOrganizePhaseFields(
    original,
    normalizeSplitTaskReplacements(original, providerResult, instruction, intent),
    effectivePromptId,
  );
  validateSplitReplacementIntent({
    intent,
    result,
    original,
    instruction,
    recommendedPromptId: effectivePromptId,
  });
  if (result.status) assertTransformAllowed(result.status);
  const policy = resolveOperationPolicy(original, result, intent, effectivePromptId);
  validateTransformedProject(original, result, {
    allowDeletions: policy.permissions.delete.length > 0,
    policy,
  });
  return { result, intent, policy };
}

export function inferSemanticRecommendedPrompt(
  instruction: string,
): RecommendedPromptId | undefined {
  if (
    /\b(organize|reorganize|structure)\b.{0,50}\bphases?\b|\bphases?\b.{0,50}\b(organize|reorganize|structure)\b/i.test(
      instruction,
    )
  )
    return "organize-phases";
  return undefined;
}

export function validateRecommendedPromptOperations(
  recommendedPromptId: RecommendedPromptId | undefined,
  intent: TransformationIntent,
): void {
  if (!recommendedPromptId) return;
  const invalid = intent.operations.find(
    (operation) => !isOperationAllowedByRecommendedPrompt(recommendedPromptId, operation.operation),
  );
  if (invalid) {
    throw new ConflictError(
      "RECOMMENDED_PROMPT_OPERATION_MISMATCH",
      `Operation ${invalid.operation} is not allowed for the ${recommendedPromptId} prompt.`,
    );
  }
}

function operationMatchesInstruction(
  operation: OperationType,
  instruction: string,
  recommendedPromptId?: RecommendedPromptId,
): boolean {
  if (
    recommendedPromptId &&
    isOperationAllowedByRecommendedPrompt(recommendedPromptId, operation)
  ) {
    return true;
  }
  const asksSplit = isSplitRequest(instruction);
  const asksPhaseSplit = isPhaseSplitRequest(instruction);
  const rules: Record<OperationType, boolean> = {
    ADD: hasAny(instruction, /\b(add|create|introduce|missing tasks?)\b/i, asksSplit),
    ADD_TASK: hasAny(instruction, /\b(add|create|introduce|missing tasks?)\b/i, asksSplit),
    ADD_PHASE: hasAny(instruction, /\b(add|create|introduce|missing tasks?)\b/i, asksPhaseSplit),
    UPDATE: hasAny(instruction, /\b(update|change|modify|rename|set)\b/i),
    UPDATE_TASK: hasAny(instruction, /\b(update|change|modify|rename|set)\b/i),
    UPDATE_PHASE: hasAny(instruction, /\b(update|change|modify|rename|set|organize|structure)\b/i),
    UPDATE_DEPENDENCY: hasAny(
      instruction,
      /\b(reorder|rearrange|sequence|sequencing|ordered|ordering|arrange|order|dependenc(?:y|ies))\b/i,
    ),
    REMOVE: hasAny(instruction, /\b(delete|remove|discard)\b/i),
    SPLIT: asksSplit || asksPhaseSplit,
    SPLIT_PHASE: asksPhaseSplit,
    SPLIT_TASK: asksSplit,
    SPLIT_REPLACE: asksSplit,
    MERGE: hasAny(instruction, /\b(merge|combine|join|consolidate)\b/i),
    MERGE_PHASE: hasAny(instruction, /\b(merge|combine|join|consolidate)\b/i),
    MERGE_TASK: hasAny(instruction, /\b(merge|combine|join|consolidate)\b/i),
    MOVE: hasAny(instruction, /\b(move|reassign|assign|place)\b/i),
    MOVE_TASK: hasAny(instruction, /\b(move|reassign|assign|place)\b/i),
    MOVE_PHASE: hasAny(instruction, /\b(move|reassign|assign|place)\b/i),
    REORDER: hasAny(
      instruction,
      /\b(reorder|rearrange|sequence|sequencing|ordered|ordering|arrange|order)\b/i,
    ),
    REORDER_TASK: hasAny(
      instruction,
      /\b(reorder|rearrange|sequence|sequencing|ordered|ordering|arrange|order)\b/i,
    ),
    REORDER_PHASE: hasAny(
      instruction,
      /\b(reorder|rearrange|sequence|sequencing|ordered|ordering|arrange|order)\b/i,
    ),
    RESCHEDULE: hasAny(instruction, /\b(reschedule|push back|due date|deadline|start date)\b/i),
    RESCHEDULE_TASK: hasAny(
      instruction,
      /\b(reschedule|push back|due date|deadline|start date)\b/i,
    ),
    DUPLICATE: hasAny(instruction, /\b(copy|duplicate)\b/i),
    DUPLICATE_TASK: hasAny(instruction, /\b(copy|duplicate)\b/i),
  };
  return rules[operation];
}

function hasAny(instruction: string, pattern: RegExp, alternative = false): boolean {
  return pattern.test(instruction) || alternative;
}

export function validateOperationPlanMatchesInstruction(
  intent: TransformationIntent,
  instruction: string,
  recommendedPromptId?: RecommendedPromptId,
): void {
  const requiredEntity: Partial<Record<OperationType, string>> = {
    ADD_TASK: "TASK",
    ADD_PHASE: "PHASE",
    UPDATE_TASK: "TASK",
    UPDATE_PHASE: "PHASE",
    SPLIT_PHASE: "PHASE",
    SPLIT_TASK: "TASK",
    SPLIT_REPLACE: "TASK",
    MERGE_PHASE: "PHASE",
    MERGE_TASK: "TASK",
    MOVE_TASK: "TASK",
    MOVE_PHASE: "PHASE",
    REORDER_TASK: "TASK",
    REORDER_PHASE: "PHASE",
    RESCHEDULE_TASK: "TASK",
    DUPLICATE_TASK: "TASK",
  };
  const invalid = intent.operations.find(
    (operation) =>
      !operationMatchesInstruction(operation.operation, instruction, recommendedPromptId) ||
      (requiredEntity[operation.operation] !== undefined &&
        operation.target.entityType !== requiredEntity[operation.operation]),
  );
  if (invalid) {
    throw new ConflictError(
      "OPERATION_NOT_REQUESTED",
      `Operation ${invalid.operation} is not supported by the user's instruction.`,
    );
  }
}

function parseStoredProposal(proposalText: string): StoredProposal {
  const stored = JSON.parse(proposalText) as
    | { kind: "planie-transformation-v1"; project: TransformedProject; policy: OperationPolicy }
    | TransformedProject;
  if ("kind" in stored) return { proposed: stored.project, policy: stored.policy };
  return { proposed: stored, policy: null };
}

function validateStoredConfirmation(
  proposalText: string,
  original: AIProjectContext,
  acknowledgeDeletions: boolean,
): TransformedProject {
  const { proposed, policy } = parseStoredProposal(proposalText);
  if (policy) {
    validateRecommendedPromptOperations(policy.recommendedPromptId ?? undefined, {
      operations: policy.operationPlan,
      requiresClarification: false,
    });
  }
  assertDestructiveAcknowledged(policy, acknowledgeDeletions);
  if (proposed.status) assertTransformAllowed(proposed.status);
  validateTransformedProject(original, proposed, {
    allowDeletions: (policy?.permissions.delete.length ?? 0) > 0,
    policy: policy ?? undefined,
  });
  return proposed;
}

function assertTransformAllowed(status: string, role?: ProjectSnapshot["project"]["accessRole"]) {
  if (role === "VIEWER") throw new ForbiddenError("Viewers cannot transform the plan");
  if (isProjectArchived(status))
    throw new ConflictError(
      "PROJECT_ARCHIVED",
      "Use project settings to archive or restore a project",
    );
}

function transformationPrompt(
  record: ProjectSnapshot,
  original: AIProjectContext,
  instruction: string,
  recommendedPromptId?: RecommendedPromptId,
) {
  const milestones = record.milestones.map(({ title, description, dueDate, status }) => ({
    title,
    description,
    dueDate,
    status,
  }));
  return buildProjectTransformationPrompt(
    { ...original, milestones },
    instruction,
    recommendedPromptId,
  );
}

function generatedIds(items: { id: string | null; ref: string | null }[]) {
  return new Map(
    items.filter(({ id }) => id === null).map(({ ref }) => [ref ?? "", crypto.randomUUID()]),
  );
}

function mapAiProviderError(error: unknown): never {
  if (!(error instanceof AIProviderError)) throw error;
  if (error.code === "CONFIGURATION")
    throw new ConfigurationError("AI_NOT_CONFIGURED", "The AI service is not configured");
  if (error.code === "AUTHENTICATION") throw new ProviderAuthenticationError();
  if (error.code === "RATE_LIMITED") throw new RateLimitError();
  if (error.code === "TIMEOUT")
    throw new ProviderRequestError("AI_PROVIDER_TIMEOUT", "The AI provider request timed out", 504);
  if (error.code === "INVALID_OUTPUT")
    throw new ProviderRequestError("AI_INVALID_OUTPUT", "The AI returned an invalid proposal");
  // throw new ProviderRequestError("AI_SERVICE_UNAVAILABLE", "The AI service is unavailable", 503);
  throw new ProviderRequestError("AI_SERVICE_UNAVAILABLE", error.message, 503);
}

function contextFrom(record: ProjectSnapshot): AIProjectContext {
  const dependencies = new Map<string, string[]>();
  for (const item of record.dependencies)
    dependencies.set(item.taskId, [...(dependencies.get(item.taskId) ?? []), item.dependsOnTaskId]);
  return createProjectContext({
    project: {
      name: record.project.name,
      description: record.project.description,
      status: record.project.status as unknown as ProjectStatus,
      priority: record.project.priority as unknown as Priority,
      startDate: record.project.startDate,
      dueDate: record.project.dueDate,
      color: record.project.color,
      icon: record.project.icon,
    },
    phases: record.phases
      .map((phase) => ({
        id: phase.id,
        name: phase.name,
        description: phase.description,
        startDate: phase.startDate,
        dueDate: phase.endDate,
        position: phase.position,
        isOnHold: phase.isOnHold,
      }))
      .sort((left, right) => left.position - right.position || left.id.localeCompare(right.id)),
    tasks: record.tasks
      .map((task) => ({
        id: task.id,
        phaseId: task.phaseId,
        title: task.title,
        description: task.description,
        status: task.status as unknown as TaskStatus,
        priority: task.priority as unknown as Priority,
        estimatedMinutes: task.estimatedMinutes,
        startDate: task.startDate,
        dueDate: task.dueDate,
        dependencies: (dependencies.get(task.id) ?? []).sort(),
      }))
      .sort((left, right) => left.id.localeCompare(right.id)),
  });
}

function snapshot(context: AIProjectContext): string {
  return JSON.stringify(context);
}

function staleProposal() {
  return new ConflictError("STALE_PROPOSAL", "Project changed after this proposal was generated");
}

function assertDestructiveAcknowledged(
  policy: OperationPolicy | null,
  acknowledgeDeletions: boolean,
): void {
  if (policy && policy.permissions.delete.length > 0 && !acknowledgeDeletions) {
    throw new ConflictError(
      "DESTRUCTIVE_CONFIRMATION_REQUIRED",
      "Acknowledge the proposed deletions before confirming this proposal.",
    );
  }
}

function expiredProposal() {
  return new ConflictError("PROPOSAL_EXPIRED", "Proposal has expired; generate a new proposal");
}

function confirmationError(error: unknown): never {
  const reason = String(error instanceof Error ? error.cause : error);
  if (reason.includes("project_ai_proposal_missing"))
    throw new NotFoundError("PROPOSAL_NOT_FOUND", PROPOSAL_NOT_FOUND);
  if (reason.includes("project_ai_project_missing"))
    throw new NotFoundError("PROJECT_NOT_FOUND", NOT_FOUND);
  if (reason.includes("project_ai_proposal_expired")) throw expiredProposal();
  if (reason.includes("project_ai_proposal_stale")) throw staleProposal();
  throw error;
}

async function generateProjectProposal(input: {
  database: Database;
  repository: ReturnType<typeof createProjectAiRepository>;
  provider: AIProvider;
  ownerId: string;
  projectId: string;
  options: {
    instruction: string;
    includeDebug?: boolean;
    recommendedPromptId?: RecommendedPromptId;
  },
}) {
  const { database, repository, provider, ownerId, projectId, options } = input;
  const { instruction, includeDebug = false, recommendedPromptId } = options;
  const startedAt = Date.now();
  const record = await loadProjectSnapshot(database, ownerId, projectId);
  if (!record) throw new NotFoundError("PROJECT_NOT_FOUND", NOT_FOUND);
  assertTransformAllowed(record.project.status, record.project.accessRole);
  const original = contextFrom(record);
  const prompt = transformationPrompt(record, original, instruction, recommendedPromptId);
  if (includeDebug) {
    console.warn("[AI Debug] Full project transformation prompt sent to Gemini:\n" + prompt);
  }
  if (new TextEncoder().encode(prompt).byteLength > 64 * 1024) {
    throw new AppError(
      "AI_PROJECT_TOO_LARGE",
      "This project is too large for a whole-project AI transformation. Edit the plan manually or use a focused Assistant request.",
      413,
    );
  }
  let usage: { inputTokens?: number; outputTokens?: number; totalTokens?: number } | undefined;
  const providerStartedAt = Date.now();
  const generated = await provider
    .generateStructuredOutput({
      prompt,
      schema: transformedProjectGeminiSchema,
      maxOutputTokens: 16_384,
      onUsage: (reported) => {
        usage = reported;
      },
      parse: (value) => transformedProjectSchema.parse(value),
    })
    .catch((error: unknown) => {
      try {
        mapAiProviderError(error);
      } catch (mappedError) {
        throw classifyTransformationError(mappedError) ?? mappedError;
      }
    });
  const { summary, project: providerResult, intent: aiIntent } = generated;
  let prepared: PreparedProposal;
  try {
    prepared = prepareProposal({
      original,
      providerResult,
      instruction,
      aiIntent,
      recommendedPromptId,
    });
  } catch (error) {
    throw classifyTransformationError(error) ?? error;
  }
  console.warn("AI transformation completed", {
    stageDurationsMs: {
      contextAndPrompt: Math.max(0, providerStartedAt - startedAt),
      provider: Date.now() - providerStartedAt,
    },
    inputTokens: usage?.inputTokens,
    outputTokens: usage?.outputTokens,
    totalTokens: usage?.totalTokens,
    estimatedInputTokens: Math.ceil(prompt.length / 4),
    promptBytes: new TextEncoder().encode(prompt).byteLength,
    phaseCount: original.phases.length,
    taskCount: original.tasks.length,
    dependencyCount: original.tasks.reduce((count, task) => count + task.dependencies.length, 0),
    operationCount: prepared.intent.operations.length,
    repairAttemptCount: 0,
  });
  return saveProposalResponse({
    repository,
    ownerId,
    projectId,
    originalSnapshot: snapshot(original),
    projectRevision: record.project.assistantRevision,
    original,
    summary,
    result: prepared.result,
    intent: prepared.intent,
    policy: prepared.policy,
    includeDebug,
    startedAt,
    instruction,
    recommendedPromptId,
  });
}

export function createProjectAiService(database: Database, provider: AIProvider) {
  const repository = createProjectAiRepository(database);
  async function pendingProposal(ownerId: string, projectId: string, proposalId: string) {
    const proposal = await repository.findProposal(ownerId, projectId, proposalId);
    if (!proposal) throw new NotFoundError("PROPOSAL_NOT_FOUND", PROPOSAL_NOT_FOUND);
    if (proposal.expiresAt < Date.now()) throw expiredProposal();
    return proposal;
  }
  return {
    generate(
      ownerId: string,
      projectId: string,
      options: {
        instruction: string;
        includeDebug?: boolean;
        recommendedPromptId?: RecommendedPromptId;
      },
    ) {
      return generateProjectProposal({ database, repository, provider, ownerId, projectId, options });
    },
    async confirm(
      ownerId: string,
      projectId: string,
      proposalId: string,
      acknowledgeDeletions = false,
    ) {
      const proposalRecord = await pendingProposal(ownerId, projectId, proposalId);
      const current = await loadProjectSnapshot(database, ownerId, projectId);
      if (!current) throw new NotFoundError("PROJECT_NOT_FOUND", NOT_FOUND);
      assertTransformAllowed(current.project.status, current.project.accessRole);
      const original = contextFrom(current);
      const projectRevision = current.project.assistantRevision;
      if (
        snapshot(original) !== proposalRecord.originalSnapshot ||
        (proposalRecord.projectRevision !== null &&
          proposalRecord.projectRevision !== projectRevision)
      ) {
        await pendingProposal(ownerId, projectId, proposalId);
        throw staleProposal();
      }
      const proposed = validateStoredConfirmation(
        proposalRecord.proposal,
        original,
        acknowledgeDeletions,
      );
      const taskIds = generatedIds(proposed.tasks);
      const phaseIds = generatedIds(proposed.phases);
      await repository
        .apply({
          proposalId,
          projectId,
          ownerId,
          projectRevision,
          proposal: proposed,
          taskIds,
          phaseIds,
        })
        .catch(confirmationError);
      return loadProjectSnapshot(database, ownerId, projectId);
    },
    async reject(ownerId: string, projectId: string, proposalId: string) {
      if (!(await repository.rejectProposal(ownerId, projectId, proposalId)))
        throw new NotFoundError("PROPOSAL_NOT_FOUND", PROPOSAL_NOT_FOUND);
      return { rejected: true };
    },
  };
}

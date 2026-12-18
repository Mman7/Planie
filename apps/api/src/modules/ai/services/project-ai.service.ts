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
  type TransformedProject,
} from "../schemas/project-ai.schema";
import { buildProjectTransformationPrompt } from "../prompts/project-transformation.prompt";
import { createProjectAiRepository } from "../repositories/project-ai.repository";
import { validateTransformedProject } from "./project-ai.validation";
import {
  loadProjectSnapshot,
  type ProjectSnapshot,
} from "../../planning/project-snapshot.repository";
import { createProjectContext, type AIProjectContext } from "./project-context.service";
import {
  resolveOperationPolicy,
  resolveTransformationIntent,
  type OperationPolicy,
} from "./project-ai.behavior";
const PROPOSAL_TTL_MS = 15 * 60 * 1000;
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

export function normalizeSplitTaskReplacements(
  original: AIProjectContext,
  proposal: TransformedProject,
  instruction: string,
): TransformedProject {
  if (!isSplitRequest(instruction)) return proposal;
  if (isPhaseSplitRequest(instruction)) return restoreMissingTasks(original, proposal);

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

interface PreparedProposal {
  result: TransformedProject;
  intent: TransformationIntent;
  policy: OperationPolicy;
}

interface StoredProposal {
  proposed: TransformedProject;
  policy: OperationPolicy | null;
}

function prepareProposal(
  original: AIProjectContext,
  providerResult: TransformedProject,
  instruction: string,
  aiIntent: TransformationIntent | undefined,
): PreparedProposal {
  const intent = resolveTransformationIntent(instruction, aiIntent, original);
  const result = normalizeSplitTaskReplacements(original, providerResult, instruction);
  if (result.status) assertTransformAllowed(result.status);
  const policy = resolveOperationPolicy(original, result, intent);
  validateTransformedProject(original, result, {
    allowDeletions: policy.permissions.delete.length > 0,
    policy,
  });
  return { result, intent, policy };
}

function parseStoredProposal(proposalText: string): StoredProposal {
  const stored = JSON.parse(proposalText) as
    | { kind: "planie-transformation-v1"; project: TransformedProject; policy: OperationPolicy }
    | TransformedProject;
  if ("kind" in stored) return { proposed: stored.project, policy: stored.policy };
  return { proposed: stored, policy: null };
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
) {
  const milestones = record.milestones.map(({ title, description, dueDate, status }) => ({
    title,
    description,
    dueDate,
    status,
  }));
  return buildProjectTransformationPrompt({ ...original, milestones }, instruction);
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
      .sort((left, right) => left.id.localeCompare(right.id)),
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

function updatedTask(
  task: TransformedProject["tasks"][number],
  original: AIProjectContext["tasks"][number],
) {
  const fields = [
    ["title", task.title, original.title],
    ["description", task.description, original.description],
    ["priority", task.priority, original.priority],
    ["status", task.status, original.status],
    ["estimatedMinutes", task.estimatedMinutes, original.estimatedMinutes],
    ["phaseId", task.phaseId, original.phaseId],
    ["startDate", task.startDate, original.startDate],
    ["dueDate", task.dueDate, original.dueDate],
    ["dependencies", task.dependencies, original.dependencies],
  ]
    .filter(([, next, previous]) => JSON.stringify(next) !== JSON.stringify(previous))
    .map(([field]) => field);
  return fields.length ? { type: "task", id: task.id, title: task.title, fields } : undefined;
}

function changeSummary(original: AIProjectContext, proposal: TransformedProject) {
  const oldTasks = new Map(original.tasks.map((task) => [task.id, task]));
  const oldPhases = new Map(original.phases.map((phase) => [phase.id, phase]));
  const added = [
    ...proposal.phases
      .filter((phase) => phase.id === null)
      .map((phase) => ({ type: "phase", name: phase.name })),
    ...proposal.tasks
      .filter((task) => task.id === null)
      .map((task) => ({ type: "task", title: task.title })),
    ...(proposal.newMilestones ?? []).map((item) => ({
      type: "milestone",
      title: `${item.title} (due ${item.dueDate})`,
    })),
  ];
  const updated = proposal.tasks.flatMap((task) => {
    if (!task.id) return [];
    const old = oldTasks.get(task.id);
    if (!old) return [];
    const change = updatedTask(task, old);
    if (!change) return [];
    return [change];
  });
  for (const phase of proposal.phases) {
    if (!phase.id) continue;
    const old = oldPhases.get(phase.id);
    if (!old) continue;
    const fields: string[] = [];
    if (phase.name !== old.name) fields.push("name");
    if (phase.description !== old.description) fields.push("description");
    if (fields.length) updated.push({ type: "phase", id: phase.id, title: phase.name, fields });
  }
  const oldIds = new Set([...oldPhases.keys(), ...oldTasks.keys()]);
  const nextIds = new Set([...entityIds(proposal.phases), ...entityIds(proposal.tasks)]);
  return { added, updated, removed: [...oldIds].filter((id) => !nextIds.has(id)) };
}

function entityIds(entities: { id: string | null }[]) {
  const ids: string[] = [];
  for (const entity of entities) {
    if (entity.id) ids.push(entity.id);
  }
  return ids;
}

interface TransformationChange {
  type: string;
  entityId: string | null;
  entityName: string;
  field: string;
  before: unknown;
  after: unknown;
}

function compareFields(
  changes: TransformationChange[],
  input: {
    type: string;
    entityId: string | null;
    entityName: string;
    before: Record<string, unknown>;
    after: Record<string, unknown>;
    fields: string[];
  },
) {
  for (const field of input.fields) {
    if (JSON.stringify(input.before[field]) !== JSON.stringify(input.after[field]))
      changes.push({
        type: input.type,
        entityId: input.entityId,
        entityName: input.entityName,
        field,
        before: input.before[field],
        after: input.after[field],
      });
  }
}

function fieldChanges(
  original: AIProjectContext,
  proposal: TransformedProject,
): TransformationChange[] {
  const changes: TransformationChange[] = [];
  compareFields(changes, {
    type: "PROJECT_UPDATED",
    entityId: null,
    entityName: proposal.name,
    before: original.project,
    after: proposal,
    fields: ["name", "description", "status", "priority", "startDate", "dueDate", "color", "icon"],
  });
  appendPhaseChanges(changes, original.phases, proposal.phases);
  appendTaskChanges(changes, original.tasks, proposal.tasks);
  return changes;
}

function appendPhaseChanges(
  changes: TransformationChange[],
  original: AIProjectContext["phases"],
  proposed: TransformedProject["phases"],
) {
  const oldPhases = new Map(original.map((phase) => [phase.id, phase]));
  for (const phase of proposed) {
    const old = phase.id ? oldPhases.get(phase.id) : undefined;
    if (old)
      compareFields(changes, {
        type: "PHASE_UPDATED",
        entityId: phase.id,
        entityName: phase.name,
        before: old,
        after: phase,
        fields: ["name", "description", "startDate", "dueDate", "position", "isOnHold"],
      });
    else
      changes.push({
        type: "PHASE_ADDED",
        entityId: null,
        entityName: phase.name,
        field: "entity",
        before: null,
        after: phase,
      });
  }
  for (const phase of original) {
    if (!proposed.some((item) => item.id === phase.id))
      changes.push({
        type: "PHASE_DELETED",
        entityId: phase.id,
        entityName: phase.name,
        field: "entity",
        before: phase,
        after: null,
      });
  }
}

function appendTaskChanges(
  changes: TransformationChange[],
  original: AIProjectContext["tasks"],
  proposed: TransformedProject["tasks"],
) {
  const oldTasks = new Map(original.map((task) => [task.id, task]));
  for (const task of proposed) {
    const old = task.id ? oldTasks.get(task.id) : undefined;
    if (old)
      compareFields(changes, {
        type: "TASK_UPDATED",
        entityId: task.id,
        entityName: task.title,
        before: old,
        after: task,
        fields: [
          "title",
          "description",
          "status",
          "priority",
          "estimatedMinutes",
          "startDate",
          "dueDate",
          "phaseId",
          "dependencies",
        ],
      });
    else
      changes.push({
        type: "TASK_ADDED",
        entityId: null,
        entityName: task.title,
        field: "entity",
        before: null,
        after: task,
      });
  }
  for (const task of original) {
    if (!proposed.some((item) => item.id === task.id))
      changes.push({
        type: "TASK_DELETED",
        entityId: task.id,
        entityName: task.title,
        field: "entity",
        before: task,
        after: null,
      });
  }
}

interface SaveProposalResponseInput {
  repository: ReturnType<typeof createProjectAiRepository>;
  ownerId: string;
  projectId: string;
  originalSnapshot: string;
  projectRevision: number;
  original: AIProjectContext;
  summary: string;
  result: TransformedProject;
  intent: TransformationIntent;
  policy: OperationPolicy;
  includeDebug: boolean;
  startedAt: number;
  instruction: string;
}

async function saveProposalResponse(input: SaveProposalResponseInput) {
  const proposalId = crypto.randomUUID();
  await input.repository.saveProposal({
    id: proposalId,
    ownerId: input.ownerId,
    projectId: input.projectId,
    originalSnapshot: input.originalSnapshot,
    projectRevision: input.projectRevision,
    proposal: {
      kind: "planie-transformation-v1",
      project: input.result,
      intent: input.intent,
      policy: input.policy,
    },
    expiresAt: Date.now() + PROPOSAL_TTL_MS,
  });
  const expiresAt = new Date(Date.now() + PROPOSAL_TTL_MS).toISOString();
  const response = {
    proposalId,
    summary: input.summary,
    originalProject: input.original,
    proposedProject: { project: input.result },
    changes: changeSummary(input.original, input.result),
    fieldChanges: fieldChanges(input.original, input.result),
    expiresAt,
  };
  if (!input.includeDebug) return response;
  return {
    ...response,
    debug: {
      provider: "Gemini",
      model: undefined,
      durationMs: Date.now() - input.startedAt,
      generatedAt: new Date().toISOString(),
      responseStatus: "success",
      stages: {
        projectContext: input.original,
        userInstruction: input.instruction,
        rawProviderResponse: null,
        parsedStructuredJson: input.result,
        zodValidation: "passed",
        domainValidation: "passed",
        finalProposedProject: input.result,
      },
    },
  };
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
    async generate(ownerId: string, projectId: string, instruction: string, includeDebug = false) {
      const startedAt = Date.now();
      const record = await loadProjectSnapshot(database, ownerId, projectId);
      if (!record) throw new NotFoundError("PROJECT_NOT_FOUND", NOT_FOUND);
      assertTransformAllowed(record.project.status, record.project.accessRole);
      const original = contextFrom(record);
      const prompt = transformationPrompt(record, original, instruction);
      if (new TextEncoder().encode(prompt).byteLength > 64 * 1024) {
        throw new AppError(
          "AI_PROJECT_TOO_LARGE",
          "This project is too large for a whole-project AI transformation. Edit the plan manually or use a focused Assistant request.",
          413,
        );
      }
      const generated = await provider
        .generateStructuredOutput({
          prompt,
          schema: transformedProjectGeminiSchema,
          maxOutputTokens: 16_384,
          parse: (value) => transformedProjectSchema.parse(value),
        })
        .catch(mapAiProviderError);
      const { summary, project: providerResult, intent: aiIntent } = generated;
      const { result, intent, policy } = prepareProposal(
        original,
        providerResult,
        instruction,
        aiIntent,
      );
      return saveProposalResponse({
        repository,
        ownerId,
        projectId,
        originalSnapshot: snapshot(original),
        projectRevision: record.project.assistantRevision,
        original,
        summary,
        result,
        intent,
        policy,
        includeDebug,
        startedAt,
        instruction,
      });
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
      const { proposed, policy: storedPolicy } = parseStoredProposal(proposalRecord.proposal);
      assertDestructiveAcknowledged(storedPolicy, acknowledgeDeletions);
      if (proposed.status) assertTransformAllowed(proposed.status);
      validateTransformedProject(original, proposed, {
        allowDeletions: (storedPolicy?.permissions.delete.length ?? 0) > 0,
        policy: storedPolicy ?? undefined,
      });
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

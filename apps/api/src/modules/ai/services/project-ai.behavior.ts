import { ConflictError } from "../../../lib/errors";
import type {
  OperationIntent,
  OperationType,
  RecommendedPromptId,
  TransformationIntent,
  TransformedProject,
} from "../schemas/project-ai.schema";
import type { AIProjectContext } from "./project-context.service";
import { resolveTargets, type ResolvableEntityType } from "./target-resolution.service";

export const POLICY_VERSION = "3";
export const PROMPT_VERSION = "3";

const TASK_PRIORITY = "task.priority";
const TASK_PHASE_ID = "task.phaseId";
const TASK_START_DATE = "task.startDate";
const TASK_DUE_DATE = "task.dueDate";
const PHASE_POSITION = "phase.position";
const PHASE_NAME = "phase.name";
const PHASE_DESCRIPTION = "phase.description";
const ENTITY_TASK = "task";
const ENTITY_PHASE = "phase";
const ENTITY_PROJECT = "project";
const FIELD_STATUS = "status";
const FIELD_TITLE = "title";
const FIELD_NAME = "name";
const FIELD_DESCRIPTION = "description";
const TASK_DEPENDENCIES = "task.dependencies";

export interface OperationPolicy {
  operationPlan: OperationIntent[];
  permissions: {
    create: string[];
    update: string[];
    delete: string[];
    relationships: string[];
  };
  preservation: {
    existingEntityIds: string[];
    protectedFields: string[];
    protectedRelationships: string[];
  };
  requiresDestructiveConfirmation: boolean;
  policyVersion: string;
  promptVersion: string;
  recommendedPromptId: RecommendedPromptId | null;
}

export const RECOMMENDED_PROMPT_OPERATIONS: Record<RecommendedPromptId, readonly OperationType[]> =
  {
    "organize-phases": ["ADD_PHASE", "UPDATE_PHASE", "MOVE_TASK", "REORDER_PHASE", "ADD_TASK"],
    "fill-gaps": ["ADD_TASK", "ADD_PHASE"],
    "break-down-tasks": ["SPLIT_REPLACE"],
    "improve-sequence": ["REORDER_TASK", "REORDER_PHASE", "UPDATE_DEPENDENCY"],
  };

export function isOperationAllowedByRecommendedPrompt(
  recommendedPromptId: RecommendedPromptId,
  operation: OperationType,
): boolean {
  return RECOMMENDED_PROMPT_OPERATIONS[recommendedPromptId].includes(operation);
}

const OPERATION_PATTERNS: { operation: OperationType; pattern: RegExp }[] = [
  { operation: "MERGE", pattern: /\b(merge|combine|join|consolidate)\b/i },
  {
    operation: "SPLIT",
    pattern:
      /\b(split|divide|break\s*down|decompose|smaller|granular|granularity)\b|\bbreak\b(?:\s+\w+){0,4}\s+into\b/i,
  },
  { operation: "MOVE", pattern: /\b(move|reassign|assign|place)\b/i },
  {
    operation: "REORDER",
    pattern:
      /\b(rearrange|reorder|sequence|sequencing|ordered|ordering)\b|\border of\b|\barrange\b/i,
  },
  { operation: "RESCHEDULE", pattern: /\b(reschedule|push back|deadline|adjust.*date)\b/i },
  { operation: "DUPLICATE", pattern: /\b(copy|duplicate|make a copy)\b/i },
  { operation: "REMOVE", pattern: /\b(delete|remove|discard)\b/i },
  { operation: "ADD", pattern: /\b(add|create|introduce)\b/i },
  { operation: "UPDATE", pattern: /\b(change|update|rename|set|modify)\b/i },
];

function inferEntityType(instruction: string): OperationIntent["target"]["entityType"] {
  if (/\bphase(s)?\b/i.test(instruction)) return "PHASE";
  if (/\btask(s)?\b/i.test(instruction)) return "TASK";
  if (/\bproject\b/i.test(instruction)) return "PROJECT";
  return "PROJECT";
}

function inferOperationEntityTypes(
  operation: OperationType,
  instruction: string,
): OperationIntent["target"]["entityType"][] {
  const mentionsTasks = /\btasks?\b/i.test(instruction);
  const mentionsPhases = /\bphases?\b/i.test(instruction);
  const multipleTypes = ["ADD", "REORDER"].includes(operation) && mentionsTasks && mentionsPhases;
  if (multipleTypes) return ["TASK", "PHASE"];
  const taskOnly = ["ADD", "MOVE"].includes(operation) && mentionsTasks;
  if (taskOnly) return ["TASK"];
  if (operation === "SPLIT" && mentionsPhases) return ["PHASE"];
  return [inferEntityType(instruction)];
}

function fallbackOperations(instruction: string): OperationIntent[] {
  const referencedIds =
    instruction.match(
      /[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi,
    ) ?? [];
  return OPERATION_PATTERNS.filter(
    ({ operation, pattern }) =>
      pattern.test(instruction) &&
      !(operation === "MOVE" && /\bplace each (?:new )?tasks?\b/i.test(instruction)),
  ).flatMap(({ operation }) =>
    inferOperationEntityTypes(operation, instruction).map((entityType) => {
      const destructive =
        operation === "REMOVE" ||
        operation === "MERGE" ||
        /\b(replace|delete|remove|merge|combine|consolidate)\b/i.test(instruction);
      return {
        operation,
        target: {
          entityType,
          ids: operation === "MERGE" || operation === "REMOVE" ? referencedIds : [],
        },
        scope: "TARGET_ONLY" as const,
        requestedChanges: [instruction],
        destructive,
        explicitlyAuthorizedDeletions:
          operation === "MERGE" || operation === "REMOVE" ? referencedIds : [],
      };
    }),
  );
}

function resolveNamedMergeIds(
  original: AIProjectContext | undefined,
  instruction: string,
): { destination: string | null; source: string[] } {
  if (!original) return { destination: null, source: [] };
  const lower = instruction.toLowerCase();
  const matched = original.phases
    .filter((phase) => lower.includes(phase.name.toLowerCase()))
    .map((phase) => phase.id);
  if (matched.length < 2) return { destination: null, source: [] };

  const intoMatch = /(?:into|in to)\s+(?:the\s+)?([a-z][a-z0-9 /_-]*)/i.exec(lower);
  let destination = matched.at(-1) ?? null;
  if (intoMatch) {
    const destinationName = intoMatch.at(1)?.trim();
    const namedDestination = destinationName
      ? original.phases.find((phase) =>
          destinationName.toLowerCase().includes(phase.name.toLowerCase()),
        )
      : undefined;
    if (namedDestination) destination = namedDestination.id;
  }
  return { destination, source: matched.filter((id) => id !== destination) };
}

function fallbackIntent(
  instruction: string,
  original: AIProjectContext | undefined,
): TransformationIntent {
  const fallback = fallbackOperations(instruction);
  const namedMerge = fallback.some((operation) => operation.operation === "MERGE")
    ? resolveNamedMergeIds(original, instruction)
    : null;
  if (namedMerge && namedMerge.source.length > 0) {
    const operations = fallback.map((operation) =>
      operation.operation === "MERGE"
        ? {
            ...operation,
            target: {
              entityType: "PHASE" as const,
              ids: namedMerge.destination ? [namedMerge.destination] : namedMerge.source,
            },
            explicitlyAuthorizedDeletions: namedMerge.source,
            destructive: true,
          }
        : operation,
    );
    return { operations, requiresClarification: false };
  }

  if (
    fallback.some(
      (operation) =>
        operation.operation === "MERGE" && operation.explicitlyAuthorizedDeletions.length === 0,
    )
  ) {
    return {
      operations: [],
      requiresClarification: true,
      clarificationReason:
        "Choose the source and destination entities to merge, and explicitly confirm the entities that will be removed.",
    };
  }
  return {
    operations: fallback,
    requiresClarification: fallback.length === 0,
    clarificationReason:
      fallback.length === 0
        ? "The requested operation could not be determined safely. Clarify the intended change."
        : undefined,
  };
}

const CANONICAL_MAP: Record<string, Record<string, OperationType>> = {
  ADD: { PHASE: "ADD_PHASE", TASK: "ADD_TASK" },
  UPDATE: { PHASE: "UPDATE_PHASE", TASK: "UPDATE_TASK" },
  SPLIT: { PHASE: "SPLIT_PHASE", TASK: "SPLIT_REPLACE" },
  SPLIT_TASK: { TASK: "SPLIT_REPLACE" },
  MERGE: { PHASE: "MERGE_PHASE", TASK: "MERGE_TASK" },
  MOVE: { PHASE: "MOVE_PHASE", TASK: "MOVE_TASK" },
  REORDER: { PHASE: "REORDER_PHASE", TASK: "REORDER_TASK" },
  RESCHEDULE: { TASK: "RESCHEDULE_TASK" },
  DUPLICATE: { TASK: "DUPLICATE_TASK" },
};

function canonicalOperation(operation: OperationIntent): OperationIntent {
  const canonical = CANONICAL_MAP[operation.operation]?.[operation.target.entityType];
  return canonical ? { ...operation, operation: canonical } : operation;
}

function canonicalizeIntent(intent: TransformationIntent): TransformationIntent {
  return { ...intent, operations: intent.operations.map(canonicalOperation) };
}

function hasResolvableTarget(
  operation: OperationIntent,
): operation is OperationIntent & { target: { entityType: ResolvableEntityType; ids: string[] } } {
  return operation.target.entityType === "PHASE" || operation.target.entityType === "TASK";
}

function operationDeletionIds(
  operation: OperationIntent,
  instruction: string,
  original: AIProjectContext | undefined,
  mergeSources: string[],
): string[] {
  if (operation.operation === "REMOVE") {
    if (!original || !hasResolvableTarget(operation)) return [];
    const entities = operation.target.entityType === "PHASE" ? original.phases : original.tasks;
    const textualIds = entities
      .map((entity) => entity.id)
      .filter((id) => instruction.toLowerCase().includes(id.toLowerCase()));
    const resolution = resolveTargets(
      original,
      instruction,
      operation.target.entityType,
      textualIds,
    );
    return resolution.status === "RESOLVED" ? resolution.ids : [];
  }
  if (["SPLIT_REPLACE", "SPLIT_TASK"].includes(operation.operation)) {
    return [
      ...new Set(operation.replacementMappings?.map((mapping) => mapping.originalTaskId) ?? []),
    ];
  }
  return [...new Set(mergeSources)];
}

function resolveOperationTarget(
  operation: OperationIntent,
  explicitIds: string[],
  instruction: string,
  original?: AIProjectContext,
): OperationIntent {
  if (!original || !hasResolvableTarget(operation)) {
    return operation;
  }
  const resolution = resolveTargets(original, instruction, operation.target.entityType, [
    ...new Set([...operation.target.ids, ...explicitIds]),
  ]);
  if (resolution.status === "AMBIGUOUS") {
    throw new ConflictError(
      "AMBIGUOUS_TARGET",
      resolution.reason ?? "The target entity is ambiguous and needs clarification.",
    );
  }
  if (resolution.status === "NOT_FOUND" && operation.target.ids.length > 0) {
    throw new ConflictError(
      "TARGET_NOT_FOUND",
      resolution.reason ?? `The requested target was not found in the ${ENTITY_PROJECT}.`,
    );
  }
  if (resolution.status === "RESOLVED" && operation.target.ids.length === 0) {
    return { ...operation, target: { ...operation.target, ids: resolution.ids } };
  }
  return operation;
}

function normalizeOperationIntent(
  operation: OperationIntent,
  instruction: string,
  original?: AIProjectContext,
): OperationIntent {
  const namedIds =
    operation.operation === "MERGE"
      ? resolveNamedMergeIds(original, instruction)
      : { destination: null, source: [] };
  const destructive =
    operation.destructive || ["REMOVE", "MERGE", "SPLIT_REPLACE"].includes(operation.operation);
  const explicitIds = operationDeletionIds(operation, instruction, original, namedIds.source);

  const targetOperation =
    operation.operation === "REMOVE"
      ? { ...operation, target: { ...operation.target, ids: explicitIds } }
      : operation;
  const resolved = resolveOperationTarget(targetOperation, explicitIds, instruction, original);
  if (["REMOVE", "MERGE"].includes(resolved.operation) && !destructive) {
    throw new ConflictError(
      "DESTRUCTIVE_APPROVAL_REQUIRED",
      `${resolved.operation} requires explicit destructive approval.`,
    );
  }
  if (resolved.operation === "MERGE" && explicitIds.length === 0) {
    throw new ConflictError(
      "CLARIFICATION_REQUIRED",
      "Choose the source and destination entities to merge, and explicitly confirm the entities that will be removed.",
    );
  }
  return canonicalOperation({
    ...resolved,
    destructive,
    explicitlyAuthorizedDeletions: explicitIds,
  });
}

export function resolveTransformationIntent(
  instruction: string,
  aiIntent: TransformationIntent | undefined,
  original?: AIProjectContext,
): TransformationIntent {
  const determined = fallbackIntent(instruction, original);
  if (!aiIntent) return canonicalizeIntent(determined);
  if (aiIntent.requiresClarification) {
    if (!determined.requiresClarification) return canonicalizeIntent(determined);
    throw new ConflictError(
      "CLARIFICATION_REQUIRED",
      aiIntent.clarificationReason ??
        determined.clarificationReason ??
        "The instruction is ambiguous and needs clarification.",
    );
  }
  if (aiIntent.operations.length === 0) return canonicalizeIntent(determined);
  return {
    ...aiIntent,
    operations: aiIntent.operations.map((operation) =>
      normalizeOperationIntent(operation, instruction, original),
    ),
  };
}

function addUpdateFields(text: string, update: string[]): void {
  if (/\b(priority)\b/i.test(text)) update.push(TASK_PRIORITY, `${ENTITY_PROJECT}.priority`);
  if (/\b(title|name|rename)\b/i.test(text))
    update.push(
      `${ENTITY_TASK}.${FIELD_TITLE}`,
      `${ENTITY_PHASE}.${FIELD_NAME}`,
      `${ENTITY_PROJECT}.${FIELD_NAME}`,
    );
  if (/\b(description|details)\b/i.test(text))
    update.push(
      `${ENTITY_TASK}.${FIELD_DESCRIPTION}`,
      `${ENTITY_PHASE}.${FIELD_DESCRIPTION}`,
      `${ENTITY_PROJECT}.${FIELD_DESCRIPTION}`,
    );
  if (/\b(status(?:es)?|progress|complete|completed)\b/i.test(text))
    update.push(`${ENTITY_TASK}.${FIELD_STATUS}`);
  if (/\b(date|due|deadline|start)\b/i.test(text))
    update.push(
      TASK_START_DATE,
      TASK_DUE_DATE,
      `${ENTITY_PHASE}.startDate`,
      `${ENTITY_PHASE}.dueDate`,
      `${ENTITY_PROJECT}.startDate`,
      `${ENTITY_PROJECT}.dueDate`,
    );
  if (/\b(status|progress)\b/i.test(text)) update.push(`${ENTITY_PROJECT}.${FIELD_STATUS}`);
}

function addTaskUpdateFields(text: string, update: string[]): void {
  if (/\bpriority\b/i.test(text)) update.push(TASK_PRIORITY);
  if (/\b(title|rename|name)\b/i.test(text)) update.push(`${ENTITY_TASK}.${FIELD_TITLE}`);
  if (/\b(description|details)\b/i.test(text)) update.push(`${ENTITY_TASK}.${FIELD_DESCRIPTION}`);
  if (/\bstatus|progress|complete|completed\b/i.test(text))
    update.push(`${ENTITY_TASK}.${FIELD_STATUS}`);
  if (/\b(date|due|deadline|start)\b/i.test(text)) update.push(TASK_START_DATE, TASK_DUE_DATE);
  if (/\b(estimate|estimated|duration|workload)\b/i.test(text))
    update.push("task.estimatedMinutes");
}

function addPhaseUpdateFields(text: string, update: string[]): void {
  if (/\b(name|title|rename)\b/i.test(text)) update.push(PHASE_NAME);
  if (/\b(description|details)\b/i.test(text)) update.push(PHASE_DESCRIPTION);
  if (/\b(date|due|deadline|start)\b/i.test(text))
    update.push(`${ENTITY_PHASE}.startDate`, `${ENTITY_PHASE}.dueDate`);
}

interface MutablePermissions {
  create: string[];
  update: string[];
  deleteIds: string[];
  relationships: string[];
}

function addCreationPermissions(operation: OperationIntent, permissions: MutablePermissions): void {
  if (["ADD", "DUPLICATE", "DUPLICATE_TASK"].includes(operation.operation)) {
    permissions.create.push("phase", "task", "milestone");
  }
  if (["SPLIT", "SPLIT_PHASE"].includes(operation.operation)) {
    permissions.create.push("phase", "task", "milestone");
  }
  if (["SPLIT_TASK", "SPLIT_REPLACE"].includes(operation.operation))
    permissions.create.push("task");
  if (operation.operation === "ADD_TASK") permissions.create.push("task");
  if (operation.operation === "ADD_PHASE") permissions.create.push("phase");
}

function addRelationshipPermissions(
  operation: OperationIntent,
  permissions: MutablePermissions,
): void {
  if (["MERGE", "MERGE_PHASE", "MERGE_TASK"].includes(operation.operation)) {
    permissions.relationships.push(TASK_PHASE_ID, PHASE_POSITION);
  }
  if (
    [
      "MOVE",
      "MOVE_TASK",
      "MOVE_PHASE",
      "SPLIT",
      "SPLIT_PHASE",
      "SPLIT_TASK",
      "SPLIT_REPLACE",
    ].includes(operation.operation)
  ) {
    permissions.relationships.push(TASK_PHASE_ID, PHASE_POSITION);
  }
  if (["REORDER", "REORDER_TASK", "REORDER_PHASE"].includes(operation.operation)) {
    permissions.relationships.push(PHASE_POSITION, "task.position");
  }
  if (operation.operation === "UPDATE_DEPENDENCY")
    permissions.relationships.push(TASK_DEPENDENCIES);
  if (operation.operation === "SPLIT_REPLACE") permissions.relationships.push(TASK_DEPENDENCIES);
}

function addUpdatePermissions(operation: OperationIntent, permissions: MutablePermissions): void {
  if (operation.operation === "UPDATE")
    addUpdateFields(operation.requestedChanges.join(" "), permissions.update);
  if (operation.operation === "UPDATE_TASK")
    addTaskUpdateFields(operation.requestedChanges.join(" "), permissions.update);
  if (operation.operation === "UPDATE_PHASE")
    addPhaseUpdateFields(operation.requestedChanges.join(" "), permissions.update);
  if (["RESCHEDULE", "RESCHEDULE_TASK"].includes(operation.operation)) {
    permissions.update.push(TASK_START_DATE, TASK_DUE_DATE, "phase.startDate", "phase.dueDate");
  }
  if (
    [
      "MOVE",
      "MOVE_TASK",
      "MOVE_PHASE",
      "SPLIT",
      "SPLIT_PHASE",
      "SPLIT_TASK",
      "SPLIT_REPLACE",
    ].includes(operation.operation)
  ) {
    permissions.update.push(TASK_PHASE_ID);
  }
  if (["SPLIT", "SPLIT_PHASE", "SPLIT_TASK", "SPLIT_REPLACE"].includes(operation.operation)) {
    permissions.update.push(PHASE_NAME, PHASE_DESCRIPTION, PHASE_POSITION);
  }
  if (["REORDER", "REORDER_TASK", "REORDER_PHASE"].includes(operation.operation)) {
    permissions.update.push(PHASE_POSITION, "task.position");
  }
}

function addDeletionPermissions(operation: OperationIntent, permissions: MutablePermissions): void {
  if (
    ["MERGE", "MERGE_PHASE", "MERGE_TASK", "REMOVE", "SPLIT_REPLACE"].includes(operation.operation)
  ) {
    permissions.deleteIds.push(...operation.explicitlyAuthorizedDeletions);
  }
}

function addOperationPermissions(
  operation: OperationIntent,
  permissions: MutablePermissions,
): void {
  addCreationPermissions(operation, permissions);
  addRelationshipPermissions(operation, permissions);
  addUpdatePermissions(operation, permissions);
  addDeletionPermissions(operation, permissions);
}

export function resolveOperationPolicy(
  original: AIProjectContext,
  _proposed: TransformedProject,
  intent: TransformationIntent,
  recommendedPromptId?: RecommendedPromptId,
): OperationPolicy {
  if (
    recommendedPromptId &&
    intent.operations.some(
      (operation) =>
        !isOperationAllowedByRecommendedPrompt(recommendedPromptId, operation.operation),
    )
  ) {
    throw new ConflictError(
      "RECOMMENDED_PROMPT_OPERATION_MISMATCH",
      `The operation plan contains an operation that is not allowed for ${recommendedPromptId}.`,
    );
  }
  const permissions: MutablePermissions = {
    create: [],
    update: [],
    deleteIds: [],
    relationships: [],
  };
  for (const operation of intent.operations) {
    addOperationPermissions(operation, permissions);
  }
  // ORGANIZE_PHASES has a semantic field boundary independent of the model's
  // wording: phase details may be improved, while dates and hold state stay protected.
  if (recommendedPromptId === "organize-phases") {
    permissions.update = permissions.update.filter(
      (field) =>
        !field.startsWith("phase.") ||
        [PHASE_NAME, PHASE_DESCRIPTION, PHASE_POSITION].includes(field),
    );
    permissions.update.push(PHASE_NAME, PHASE_DESCRIPTION, PHASE_POSITION);
  }

  const existingEntityIds = [
    ...original.phases.map((phase) => phase.id),
    ...original.tasks.map((phase) => phase.id),
  ];
  const requiresDestructiveConfirmation =
    permissions.deleteIds.length > 0 ||
    intent.operations.some((operation) => operation.destructive);

  return {
    operationPlan: intent.operations,
    permissions: {
      create: [...new Set(permissions.create)],
      update: [...new Set(permissions.update)],
      delete: [...new Set(permissions.deleteIds)],
      relationships: [...new Set(permissions.relationships)],
    },
    preservation: {
      existingEntityIds,
      protectedFields: [
        "task.title",
        "task.description",
        "task.status",
        "task.priority",
        "task.startDate",
        "task.dueDate",
        "task.estimatedMinutes",
        TASK_DEPENDENCIES,
      ],
      protectedRelationships: [TASK_DEPENDENCIES, "task.labels", "task.comments", "milestones"],
    },
    requiresDestructiveConfirmation,
    policyVersion: POLICY_VERSION,
    promptVersion: PROMPT_VERSION,
    recommendedPromptId: recommendedPromptId ?? null,
  };
}

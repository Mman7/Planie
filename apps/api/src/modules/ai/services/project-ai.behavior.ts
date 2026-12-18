import { ConflictError } from "../../../lib/errors";
import type {
  OperationIntent,
  OperationType,
  TransformationIntent,
  TransformedProject,
} from "../schemas/project-ai.schema";
import type { AIProjectContext } from "./project-context.service";

export const POLICY_VERSION = "2";
export const PROMPT_VERSION = "2";

const TASK_PRIORITY = "task.priority";
const TASK_PHASE_ID = "task.phaseId";
const TASK_START_DATE = "task.startDate";
const TASK_DUE_DATE = "task.dueDate";
const PHASE_POSITION = "phase.position";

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
    pattern: /\b(rearrange|reorder|sequence|sequencing)\b|\border of\b|\barrange\b/i,
  },
  { operation: "RESCHEDULE", pattern: /\b(reschedule|push back|deadline|adjust.*date)\b/i },
  { operation: "DUPLICATE", pattern: /\b(copy|duplicate|make a copy)\b/i },
  { operation: "REMOVE", pattern: /\b(delete|remove|discard)\b/i },
  { operation: "ADD", pattern: /\b(add|create|introduce)\b/i },
  { operation: "UPDATE", pattern: /\b(change|update|rename|set|modify)\b/i },
];

interface NamedMergeIds {
  destination: string | null;
  source: string[];
}

function resolveNamedMergeIds(
  original: AIProjectContext | undefined,
  instruction: string,
): NamedMergeIds {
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

  return {
    destination,
    source: matched.filter((id) => id !== destination),
  };
}

function inferEntityType(instruction: string): OperationIntent["target"]["entityType"] {
  if (/\bphase(s)?\b/i.test(instruction)) return "PHASE";
  if (/\btask(s)?\b/i.test(instruction)) return "TASK";
  if (/\bproject\b/i.test(instruction)) return "PROJECT";
  return "PROJECT";
}

function fallbackOperations(instruction: string): OperationIntent[] {
  const operations: OperationIntent[] = [];
  const entityType = inferEntityType(instruction);

  const referencedIds =
    instruction.match(
      /[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi,
    ) ?? [];
  for (const { operation, pattern } of OPERATION_PATTERNS) {
    if (!pattern.test(instruction)) continue;
    const destructive =
      operation === "REMOVE" ||
      operation === "MERGE" ||
      /\b(replace|delete|remove|merge|combine|consolidate)\b/i.test(instruction);
    operations.push({
      operation,
      target: {
        entityType,
        ids: operation === "MERGE" || operation === "REMOVE" ? referencedIds : [],
      },
      scope: "TARGET_ONLY",
      requestedChanges: [instruction],
      destructive,
      explicitlyAuthorizedDeletions:
        operation === "MERGE" || operation === "REMOVE" ? referencedIds : [],
    });
  }

  return operations;
}

function fallbackIntent(
  instruction: string,
  original: AIProjectContext | undefined,
): TransformationIntent {
  const fallback = fallbackOperations(instruction);
  const namedMerge = fallback.find((operation) => operation.operation === "MERGE")
    ? resolveNamedMergeIds(original, instruction)
    : null;
  if (namedMerge && namedMerge.source.length > 0) {
    return {
      operations: fallback.map((operation) =>
        operation.operation === "MERGE"
          ? {
              ...operation,
              target: {
                entityType: "PHASE",
                ids: namedMerge.destination ? [namedMerge.destination] : namedMerge.source,
              },
              explicitlyAuthorizedDeletions: namedMerge.source,
              destructive: true,
            }
          : operation,
      ),
      requiresClarification: false,
    };
  }
  const mergeNeedsClarification = fallback.some(
    (operation) =>
      operation.operation === "MERGE" && operation.explicitlyAuthorizedDeletions.length === 0,
  );
  if (mergeNeedsClarification) {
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

export function resolveTransformationIntent(
  instruction: string,
  aiIntent: TransformationIntent | undefined,
  original?: AIProjectContext,
): TransformationIntent {
  const determined = fallbackIntent(instruction, original);
  if (aiIntent) {
    if (aiIntent.requiresClarification) {
      if (!determined.requiresClarification) return determined;
      throw new ConflictError(
        "CLARIFICATION_REQUIRED",
        aiIntent.clarificationReason ??
          determined.clarificationReason ??
          "The instruction is ambiguous and needs clarification.",
      );
    }
    if (aiIntent.operations.length > 0) {
      const normalized = aiIntent.operations.map((operation) => {
        const namedIds: NamedMergeIds =
          operation.operation === "MERGE"
            ? resolveNamedMergeIds(original, instruction)
            : { destination: null, source: [] };
        const destructive =
          operation.destructive ||
          operation.operation === "REMOVE" ||
          operation.operation === "MERGE";
        const explicitIds =
          operation.operation === "REMOVE"
            ? [...new Set([...operation.explicitlyAuthorizedDeletions, ...operation.target.ids])]
            : [...new Set([...operation.explicitlyAuthorizedDeletions, ...namedIds.source])];

        if ((operation.operation === "REMOVE" || operation.operation === "MERGE") && !destructive) {
          throw new ConflictError(
            "DESTRUCTIVE_APPROVAL_REQUIRED",
            `${operation.operation} requires explicit destructive approval.`,
          );
        }
        if (operation.operation === "MERGE" && explicitIds.length === 0) {
          throw new ConflictError(
            "CLARIFICATION_REQUIRED",
            "Choose the source and destination entities to merge, and explicitly confirm the entities that will be removed.",
          );
        }

        return { ...operation, destructive, explicitlyAuthorizedDeletions: explicitIds };
      });
      return { ...aiIntent, operations: normalized };
    }
  }

  return determined;
}

function addUpdateFields(text: string, update: string[]) {
  if (/\b(priority)\b/i.test(text)) update.push(TASK_PRIORITY, "project.priority");
  if (/\b(title|name|rename)\b/i.test(text))
    update.push("task.title", "phase.name", "project.name");
  if (/\b(description|details)\b/i.test(text))
    update.push("task.description", "phase.description", "project.description");
  if (/\b(status(?:es)?|progress|complete|completed)\b/i.test(text)) update.push("task.status");
  if (/\b(date|due|deadline|start)\b/i.test(text))
    update.push(TASK_START_DATE, TASK_DUE_DATE, "phase.startDate", "phase.dueDate");
}

interface MutablePermissions {
  create: string[];
  update: string[];
  deleteIds: string[];
  relationships: string[];
}

function addOperationPermissions(operation: OperationIntent, permissions: MutablePermissions) {
  if (["ADD", "SPLIT", "DUPLICATE"].includes(operation.operation)) {
    permissions.create.push("phase", "task", "milestone");
  }
  if (["MERGE"].includes(operation.operation)) {
    permissions.relationships.push(TASK_PHASE_ID, PHASE_POSITION);
    permissions.deleteIds.push(...operation.explicitlyAuthorizedDeletions);
  }
  if (operation.operation === "UPDATE")
    addUpdateFields(operation.requestedChanges.join(" "), permissions.update);
  if (operation.operation === "RESCHEDULE") {
    permissions.update.push(TASK_START_DATE, TASK_DUE_DATE, "phase.startDate", "phase.dueDate");
  }
  if (["MOVE", "SPLIT"].includes(operation.operation)) {
    permissions.relationships.push(TASK_PHASE_ID, PHASE_POSITION);
    permissions.update.push(TASK_PHASE_ID);
  }
  if (operation.operation === "SPLIT")
    permissions.update.push("phase.name", "phase.description", PHASE_POSITION);
  if (operation.operation === "DUPLICATE") {
    permissions.create.push("phase", "task", "milestone");
  }
  if (operation.operation === "REORDER") {
    permissions.relationships.push(PHASE_POSITION, "task.position");
    permissions.update.push(
      PHASE_POSITION,
      "task.position",
      TASK_START_DATE,
      TASK_DUE_DATE,
      "phase.startDate",
      "phase.dueDate",
    );
  }
  if (operation.operation === "REMOVE") {
    permissions.deleteIds.push(...operation.explicitlyAuthorizedDeletions);
  }
}

export function resolveOperationPolicy(
  original: AIProjectContext,
  _proposed: TransformedProject,
  intent: TransformationIntent,
): OperationPolicy {
  const permissions: MutablePermissions = {
    create: [],
    update: [],
    deleteIds: [],
    relationships: [],
  };

  for (const operation of intent.operations) {
    addOperationPermissions(operation, permissions);
  }

  const existingEntityIds = [
    ...original.phases.map((phase) => phase.id),
    ...original.tasks.map((task) => task.id),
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
        "task.dependencies",
      ],
      protectedRelationships: ["task.dependencies", "task.labels", "task.comments", "milestones"],
    },
    requiresDestructiveConfirmation,
    policyVersion: POLICY_VERSION,
    promptVersion: PROMPT_VERSION,
  };
}

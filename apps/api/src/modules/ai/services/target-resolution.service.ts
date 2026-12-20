import { TaskStatus } from "@repo/shared";
import type { AIProjectContext } from "./project-context.service";

export type ResolvableEntityType = "PHASE" | "TASK";

export interface TargetResolutionResult {
  status: "RESOLVED" | "AMBIGUOUS" | "NOT_FOUND";
  entityType: ResolvableEntityType;
  ids: string[];
  candidates: string[];
  reason?: string;
}

function normalize(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ");
}

function instructionMentionsName(instruction: string, name: string): boolean {
  const normalizedName = normalize(name);
  const candidate = normalize(instruction)
    .replace(
      /\b(update|change|rename|modify|move|transfer|split|divide|break|down|delete|remove|merge|combine|copy|duplicate|reschedule|reorder|task|tasks|phase|phases|the|this|all|my|our)\b/g,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
  if (!candidate) return false;
  const nameWords = new Set(normalizedName.split(" ").filter(Boolean));
  return candidate.split(" ").every((word) => nameWords.has(word));
}

function resolvePhaseTargets(
  original: AIProjectContext,
  instruction: string,
): TargetResolutionResult | null {
  const matches = original.phases.filter((phase) =>
    instructionMentionsName(instruction, phase.name),
  );
  if (matches.length === 1) {
    const match = matches[0];
    if (match) return { status: "RESOLVED", entityType: "PHASE", ids: [match.id], candidates: [] };
  }
  if (matches.length > 1) {
    return {
      status: "AMBIGUOUS",
      entityType: "PHASE",
      ids: [],
      candidates: matches.map((phase) => phase.id),
      reason: "More than one phase name matches the instruction.",
    };
  }
  return null;
}

function isBroadTaskRequest(instruction: string): boolean {
  return /\b(large|broad|big)\b/i.test(instruction);
}

function resolveTaskTargets(
  original: AIProjectContext,
  instruction: string,
): TargetResolutionResult | null {
  const matches = original.tasks.filter((task) => instructionMentionsName(instruction, task.title));
  if (matches.length === 1) {
    const match = matches[0];
    if (match) return { status: "RESOLVED", entityType: "TASK", ids: [match.id], candidates: [] };
  }
  if (matches.length > 1) {
    return {
      status: "AMBIGUOUS",
      entityType: "TASK",
      ids: [],
      candidates: matches.map((task) => task.id),
      reason: "More than one task name matches the instruction.",
    };
  }

  const broadResolution = resolveBroadTaskTargets(original, instruction);
  if (broadResolution) return broadResolution;
  return null;
}

function resolveBroadTaskTargets(
  original: AIProjectContext,
  instruction: string,
): TargetResolutionResult | null {
  if (!isBroadTaskRequest(instruction)) return null;
  const largeTasks = original.tasks
    .filter((task) => task.estimatedMinutes === null || task.estimatedMinutes >= 240)
    .filter((task) => task.status !== TaskStatus.Completed && task.status !== TaskStatus.Cancelled);
  if (largeTasks.length === 1) {
    const largeTask = largeTasks[0];
    if (largeTask) {
      return { status: "RESOLVED", entityType: "TASK", ids: [largeTask.id], candidates: [] };
    }
  }
  if (largeTasks.length > 1) {
    // Project-wide breakdown requests intentionally apply to every task that
    // meets the broadness heuristic; requiring one named target makes the
    // recommended "Break down large tasks" prompt unusable.
    if (/\b(tasks|them)\b/i.test(instruction) && /\b(break|split|divide)\b/i.test(instruction)) {
      return {
        status: "RESOLVED",
        entityType: "TASK",
        ids: largeTasks.map((task) => task.id),
        candidates: [],
      };
    }
    return {
      status: "AMBIGUOUS",
      entityType: "TASK",
      ids: [],
      candidates: largeTasks.map((task) => task.id),
      reason: "Several tasks could be considered large or broad.",
    };
  }
  return null;
}

export function resolveTargets(
  original: AIProjectContext,
  instruction: string,
  entityType: ResolvableEntityType,
  explicitIds: string[] = [],
): TargetResolutionResult {
  const validIds = new Set(
    entityType === "PHASE"
      ? original.phases.map((entity) => entity.id)
      : original.tasks.map((entity) => entity.id),
  );
  const invalidId = explicitIds.find((id) => !validIds.has(id));
  if (invalidId) {
    return {
      status: "NOT_FOUND",
      entityType,
      ids: [],
      candidates: [],
      reason: `No ${entityType.toLowerCase()} with ID ${invalidId} exists in this project.`,
    };
  }
  if (explicitIds.length > 0) {
    return { status: "RESOLVED", entityType, ids: [...new Set(explicitIds)], candidates: [] };
  }

  const namedResolution =
    entityType === "PHASE"
      ? resolvePhaseTargets(original, instruction)
      : resolveTaskTargets(original, instruction);
  if (namedResolution) return namedResolution;

  if (/\b(all|every|remaining|those|these|overdue)\b/i.test(instruction)) {
    const ids =
      entityType === "PHASE"
        ? original.phases.map((entity) => entity.id)
        : original.tasks.map((entity) => entity.id);
    if (ids.length > 0) return { status: "RESOLVED", entityType, ids, candidates: [] };
  }
  return {
    status: "NOT_FOUND",
    entityType,
    ids: [],
    candidates: [],
    reason: `No matching ${entityType.toLowerCase()} was found in the current project.`,
  };
}

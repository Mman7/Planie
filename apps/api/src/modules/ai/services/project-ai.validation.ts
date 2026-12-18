import { TaskStatus } from "@repo/shared";
import { DependencyCycleError, topologicalSortTaskIds } from "@repo/scheduling-engine";
import { ConflictError } from "../../../lib/errors";
import type { TransformedProject } from "../schemas/project-ai.schema";
import type { AIProjectContext } from "./project-context.service";
import type { OperationPolicy } from "./project-ai.behavior";

type PhaseProposal = TransformedProject["phases"][number];
type TaskProposal = TransformedProject["tasks"][number];

function assert(condition: boolean, code: string, message: string): asserts condition {
  if (!condition) throw new ConflictError(code, message);
}

function validDate(value: string | null): boolean {
  if (value === null) return true;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function assertUniqueIds(ids: string[], code: string, message: string): void {
  assert(new Set(ids).size === ids.length, code, message);
}

function assertDates(startDate: string | null, dueDate: string | null, entity: string): void {
  assert(validDate(startDate) && validDate(dueDate), "INVALID_DATE", `Invalid ${entity} date`);
  assert(
    !startDate || !dueDate || startDate <= dueDate,
    "INVALID_DATE_RANGE",
    `${entity} start date must be before its due date`,
  );
}

function validatePhases(
  proposed: PhaseProposal[],
  existing: Map<string, AIProjectContext["phases"][number]>,
): { ids: Set<string>; refs: Set<string> } {
  const ids = proposed.flatMap((phase) => (phase.id ? [phase.id] : []));
  const refs = proposed
    .filter((phase) => phase.id === null)
    .map((phase) => phase.ref)
    .filter((ref): ref is string => ref !== null);
  assertUniqueIds(ids, "DUPLICATE_PHASE_ID", "Proposal contains duplicate phase IDs");
  assertUniqueIds(refs, "INVALID_PHASE_REF", "Every new phase must have a unique reference");
  for (const phase of proposed) {
    assertDates(phase.startDate, phase.dueDate, "Phase");
    assert(
      Boolean(phase.id ?? phase.ref),
      "INVALID_PHASE_REF",
      "New phases need a proposal reference",
    );
    const old = phase.id ? existing.get(phase.id) : undefined;
    if (phase.id) assert(Boolean(old), "INVALID_PHASE_ID", "Phase does not belong to this project");
  }
  return { ids: new Set(ids), refs: new Set(refs) };
}

function validateTaskRelationships(
  task: TaskProposal,
  validPhases: { ids: Set<string>; refs: Set<string> },
  validTaskKeys: Set<string>,
  existing: Map<string, AIProjectContext["tasks"][number]>,
): string {
  const key = task.id ?? task.ref;
  assert(key !== null, "INVALID_TASK_REF", "New tasks need a proposal reference");
  assert(
    task.phaseId === null || validPhases.ids.has(task.phaseId),
    "INVALID_PHASE",
    "Task refers to an unknown phase",
  );
  assert(
    task.phaseRef === null || validPhases.refs.has(task.phaseRef),
    "INVALID_PHASE",
    "Task refers to an unknown new phase",
  );
  assert(!(task.phaseId && task.phaseRef), "INVALID_PHASE", "Task can reference only one phase");
  assertDates(task.startDate, task.dueDate, "Task");
  const old = task.id ? existing.get(task.id) : undefined;
  if (task.id) assert(Boolean(old), "INVALID_TASK_ID", "Task does not belong to this project");
  if (old) validateExistingTask(task, old);
  assertUniqueIds(task.dependencies, "DUPLICATE_DEPENDENCY", "Task has duplicate dependencies");
  assert(
    task.dependencies.every((dependency) => validTaskKeys.has(dependency)),
    "INVALID_DEPENDENCY",
    "Task has an unknown dependency",
  );
  assert(!task.dependencies.includes(key), "SELF_DEPENDENCY", "Task cannot depend on itself");
  return key;
}

function validateExistingTask(task: TaskProposal, old: AIProjectContext["tasks"][number]): void {
  if (old.status === TaskStatus.Completed)
    assert(
      task.status === TaskStatus.Completed,
      "COMPLETED_TASK_RESET",
      "Completed tasks must remain completed",
    );
}

function assertAcyclicDependencies(edges: Map<string, string[]>): void {
  try {
    topologicalSortTaskIds(
      [...edges.keys()],
      [...edges].flatMap(([taskId, dependencies]) =>
        dependencies.map((dependsOnTaskId) => ({ taskId, dependsOnTaskId })),
      ),
    );
  } catch (error) {
    if (!(error instanceof DependencyCycleError)) throw error;
    throw new ConflictError("CIRCULAR_DEPENDENCY", "Proposal contains circular task dependencies");
  }
}

export function validateTransformedProject(
  original: AIProjectContext,
  proposed: TransformedProject,
  options: { allowDeletions?: boolean; policy?: OperationPolicy } = {},
): void {
  if (options.policy) {
    validateMissingTasks(original.tasks, proposed.tasks, options.policy);
    validateMissingPhases(original.phases, proposed.phases, options.policy);
  }
  assert(
    proposed.name === original.project.name,
    "PROJECT_NAME_IMMUTABLE",
    "The project name cannot be changed by AI",
  );
  assertDates(
    proposed.startDate === undefined ? original.project.startDate : proposed.startDate,
    proposed.dueDate === undefined ? original.project.dueDate : proposed.dueDate,
    "Project",
  );
  const oldPhases = new Map(original.phases.map((phase) => [phase.id, phase]));
  const oldTasks = new Map(original.tasks.map((task) => [task.id, task]));
  assertUniqueIds(
    proposed.tasks.flatMap((task) => (task.id ? [task.id] : [])),
    "DUPLICATE_TASK_ID",
    "Proposal contains duplicate task IDs",
  );
  if (!options.allowDeletions) {
    assert(
      original.phases.every((phase) => proposed.phases.some((item) => item.id === phase.id)),
      "PHASE_DELETION_NOT_ALLOWED",
      "Existing phases may only be deleted when explicitly requested",
    );
    assert(
      original.tasks.every((task) => proposed.tasks.some((item) => item.id === task.id)),
      "TASK_DELETION_NOT_ALLOWED",
      "Existing tasks must be preserved",
    );
  }
  const validPhases = validatePhases(proposed.phases, oldPhases);
  const newTasks = proposed.tasks.filter((task) => task.id === null);
  const taskRefs = newTasks.map((task) => task.ref).filter((ref): ref is string => ref !== null);
  assertUniqueIds(taskRefs, "INVALID_TASK_REF", "Every new task must have a unique reference");
  assert(
    taskRefs.every((ref) => !oldTasks.has(ref)),
    "INVALID_TASK_REF",
    "New task references cannot reuse existing task IDs",
  );
  const taskKeys = new Set(
    proposed.tasks.flatMap(({ id, ref }) => {
      const key = id ?? ref;
      return key === null ? [] : [key];
    }),
  );
  const edges = new Map<string, string[]>();
  for (const task of proposed.tasks) {
    const key = validateTaskRelationships(task, validPhases, taskKeys, oldTasks);
    edges.set(key, task.dependencies);
  }
  assertAcyclicDependencies(edges);

  if (options.policy) validatePolicyPreservation(original, proposed, options.policy);
}

function validatePolicyPreservation(
  original: AIProjectContext,
  proposed: TransformedProject,
  policy: OperationPolicy,
): void {
  validateMissingTasks(original.tasks, proposed.tasks, policy);
  validateMissingPhases(original.phases, proposed.phases, policy);
  validateExistingTaskFields(original.tasks, proposed.tasks, policy);
}

function validateMissingTasks(
  originalTasks: AIProjectContext["tasks"],
  proposedTasks: TransformedProject["tasks"],
  policy: OperationPolicy,
): void {
  const proposedIds = new Set(proposedTasks.flatMap((task) => (task.id ? [task.id] : [])));
  for (const task of originalTasks) {
    if (proposedIds.has(task.id)) continue;
    assert(
      policy.permissions.delete.includes(task.id),
      "UNAUTHORIZED_ENTITY_DELETION",
      `Existing Task ${task.id} was removed without authorization`,
    );
  }
}

function validateMissingPhases(
  originalPhases: AIProjectContext["phases"],
  proposedPhases: TransformedProject["phases"],
  policy: OperationPolicy,
): void {
  const proposedIds = new Set(proposedPhases.flatMap((phase) => (phase.id ? [phase.id] : [])));
  for (const phase of originalPhases) {
    if (proposedIds.has(phase.id)) continue;
    assert(
      policy.permissions.delete.includes(phase.id),
      "UNAUTHORIZED_ENTITY_DELETION",
      `Existing Phase ${phase.id} was removed without authorization`,
    );
  }
}

function validateExistingTaskFields(
  originalTasks: AIProjectContext["tasks"],
  proposedTasks: TransformedProject["tasks"],
  policy: OperationPolicy,
): void {
  const oldTasks = new Map(originalTasks.map((task) => [task.id, task]));
  for (const task of proposedTasks) {
    if (!task.id) continue;
    const old = oldTasks.get(task.id);
    if (old) validateTaskFieldChanges(task, old, policy);
  }
}

function validateTaskFieldChanges(
  task: TransformedProject["tasks"][number],
  old: AIProjectContext["tasks"][number],
  policy: OperationPolicy,
): void {
  const values: Record<string, unknown> = {
    title: task.title,
    description: task.description,
    status: task.status,
    priority: task.priority,
    estimatedMinutes: task.estimatedMinutes,
    phaseId: task.phaseId,
    startDate: task.startDate,
    dueDate: task.dueDate,
  };
  const originalValues: Record<string, unknown> = {
    title: old.title,
    description: old.description,
    status: old.status,
    priority: old.priority,
    estimatedMinutes: old.estimatedMinutes,
    phaseId: old.phaseId,
    startDate: old.startDate,
    dueDate: old.dueDate,
  };
  for (const [field, value] of Object.entries(values)) {
    if (JSON.stringify(value) === JSON.stringify(originalValues[field])) continue;
    const permission = `task.${field}`;
    const relationshipAllowed =
      permission === "task.phaseId" && policy.permissions.relationships.includes("task.phaseId");
    assert(
      policy.permissions.update.includes(permission) || relationshipAllowed,
      "UNAUTHORIZED_FIELD_CHANGE",
      `Existing Task ${task.id ?? "unknown"} changed protected field ${field}`,
    );
  }
}

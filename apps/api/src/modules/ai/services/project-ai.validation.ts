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
    assert(
      (phase.id !== null && phase.ref === null) || (phase.id === null && phase.ref !== null),
      "INVALID_PHASE_IDENTITY",
      "Existing phases must retain their ID and new phases must use a temporary reference",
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

  if (options.policy) {
    validatePolicyPreservation(original, proposed, options.policy);
    validateSplitReplacementOperations(original, proposed, options.policy);
  }
}

function validateSplitReplacementOperations(
  original: AIProjectContext,
  proposed: TransformedProject,
  policy: OperationPolicy,
): void {
  const originalTasks = new Map(original.tasks.map((task) => [task.id, task]));
  for (const operation of policy.operationPlan.filter(
    (item) => item.operation === "SPLIT_REPLACE",
  )) {
    const mappings = operation.replacementMappings ?? [];
    assert(
      operation.destructive && mappings.length > 0,
      "INVALID_SPLIT_REPLACEMENT",
      "A replacement split must be destructive and include replacement mappings",
    );
    assert(
      new Set(mappings.map((mapping) => mapping.originalTaskId)).size === mappings.length,
      "INVALID_SPLIT_REPLACEMENT",
      "A task can only be replaced once in a split operation",
    );
    for (const mapping of mappings) {
      validateSplitReplacementMapping({
        original,
        proposed,
        policy,
        operation,
        mapping,
        originalTasks,
      });
    }
  }
}

function validateSplitReplacementMapping(input: {
  original: AIProjectContext;
  proposed: TransformedProject;
  policy: OperationPolicy;
  operation: OperationPolicy["operationPlan"][number];
  mapping: NonNullable<OperationPolicy["operationPlan"][number]["replacementMappings"]>[number];
  originalTasks: Map<string, AIProjectContext["tasks"][number]>;
}): void {
  const { original, proposed, policy, operation, mapping, originalTasks } = input;
  const originalTask = originalTasks.get(mapping.originalTaskId);
  const firstRef = mapping.dependencyMapping.firstReplacementRef;
  const finalRef = mapping.dependencyMapping.finalReplacementRef;
  const outgoing = original.tasks
    .filter((task) => task.dependencies.includes(mapping.originalTaskId))
    .map((task) => task.id)
    .sort();
  assert(
    Boolean(originalTask) &&
      operation.target.ids.includes(mapping.originalTaskId) &&
      policy.permissions.delete.includes(mapping.originalTaskId) &&
      !proposed.tasks.some((task) => task.id === mapping.originalTaskId),
    "INVALID_SPLIT_REPLACEMENT",
    `Original task ${mapping.originalTaskId} is not safely authorized for replacement`,
  );
  validateReplacementRefs({
    proposed,
    refs: mapping.replacementTaskRefs,
    firstRef,
    finalRef,
    originalTaskId: mapping.originalTaskId,
  });
  assertDependencySnapshot(mapping, originalTask?.dependencies ?? [], outgoing);
  validateReplacementIncoming(
    proposed,
    originalTask?.dependencies ?? [],
    firstRef,
    mapping.originalTaskId,
  );
  validateReplacementOutgoing(proposed, outgoing, finalRef, mapping.originalTaskId);
}

function validateReplacementRefs(input: {
  proposed: TransformedProject;
  refs: string[];
  firstRef: string;
  finalRef: string;
  originalTaskId: string;
}): void {
  const { proposed, refs, firstRef, finalRef, originalTaskId } = input;
  assert(
    refs.length >= 2 &&
      new Set(refs).size === refs.length &&
      refs[0] === firstRef &&
      refs[refs.length - 1] === finalRef &&
      refs.every((ref) => proposed.tasks.some((task) => task.id === null && task.ref === ref)),
    "INVALID_SPLIT_REPLACEMENT",
    `Replacement task refs for ${originalTaskId} are invalid`,
  );
}

function assertDependencySnapshot(
  mapping: NonNullable<OperationPolicy["operationPlan"][number]["replacementMappings"]>[number],
  incoming: string[],
  outgoing: string[],
): void {
  assert(
    JSON.stringify([...mapping.dependencyMapping.incoming].sort()) ===
      JSON.stringify([...incoming].sort()) &&
      JSON.stringify([...mapping.dependencyMapping.outgoing].sort()) === JSON.stringify(outgoing),
    "INVALID_SPLIT_REPLACEMENT",
    `Dependency mapping for ${mapping.originalTaskId} does not match the project`,
  );
}

function validateReplacementIncoming(
  proposed: TransformedProject,
  incoming: string[],
  firstRef: string,
  originalTaskId: string,
): void {
  const first = proposed.tasks.find((task) => task.ref === firstRef);
  assert(
    Boolean(first) && incoming.every((id) => first?.dependencies.includes(id)),
    "INVALID_SPLIT_REPLACEMENT",
    `Incoming dependencies for ${originalTaskId} were not preserved`,
  );
}

function validateReplacementOutgoing(
  proposed: TransformedProject,
  outgoing: string[],
  finalRef: string,
  originalTaskId: string,
): void {
  assert(
    outgoing.every((id) => {
      const task = proposed.tasks.find((candidate) => candidate.id === id);
      return (
        Boolean(task?.dependencies.includes(finalRef)) &&
        !task?.dependencies.includes(originalTaskId)
      );
    }),
    "INVALID_SPLIT_REPLACEMENT",
    `Outgoing dependencies for ${originalTaskId} were not migrated`,
  );
}

function validatePolicyPreservation(
  original: AIProjectContext,
  proposed: TransformedProject,
  policy: OperationPolicy,
): void {
  validateMissingTasks(original.tasks, proposed.tasks, policy);
  validateMissingPhases(original.phases, proposed.phases, policy);
  validateCreatedEntities(proposed, policy);
  validateProjectFields(original.project, proposed, policy);
  validateExistingTaskFields(original.tasks, proposed.tasks, policy);
  validateExistingPhaseFields(original.phases, proposed.phases, policy);
  validateOrderingPreservation(original, proposed, policy);
  validateSplitDependencyPreservation(original, proposed, policy);
}

function validateCreatedEntities(proposed: TransformedProject, policy: OperationPolicy): void {
  assert(
    policy.permissions.create.includes("phase") ||
      proposed.phases.every((phase) => phase.id !== null),
    "UNAUTHORIZED_ENTITY_CREATION",
    "A phase was added without an allowed phase creation operation",
  );
  assert(
    policy.permissions.create.includes("task") || proposed.tasks.every((task) => task.id !== null),
    "UNAUTHORIZED_ENTITY_CREATION",
    "A task was added without an allowed task creation operation",
  );
  assert(
    policy.permissions.create.includes("milestone") || (proposed.newMilestones?.length ?? 0) === 0,
    "UNAUTHORIZED_ENTITY_CREATION",
    "A milestone was added without an allowed milestone creation operation",
  );
}

function validateProjectFields(
  original: AIProjectContext["project"],
  proposed: TransformedProject,
  policy: OperationPolicy,
): void {
  const values: Record<string, unknown> = {
    name: proposed.name,
    description: proposed.description,
    status: proposed.status ?? original.status,
    priority: proposed.priority ?? original.priority,
    startDate: proposed.startDate === undefined ? original.startDate : proposed.startDate,
    dueDate: proposed.dueDate === undefined ? original.dueDate : proposed.dueDate,
    color: proposed.color === undefined ? original.color : proposed.color,
    icon: proposed.icon === undefined ? original.icon : proposed.icon,
  };
  const originalValues: Record<string, unknown> = original;
  for (const [field, value] of Object.entries(values)) {
    if (JSON.stringify(value) === JSON.stringify(originalValues[field])) continue;
    assert(
      policy.permissions.update.includes(`project.${field}`),
      "UNAUTHORIZED_FIELD_CHANGE",
      `Project changed protected field ${field}`,
    );
  }
}

function validateExistingPhaseFields(
  original: AIProjectContext["phases"],
  proposed: TransformedProject["phases"],
  policy: OperationPolicy,
): void {
  const originals = new Map(original.map((phase) => [phase.id, phase]));
  const phaseFields = ["name", "description", "startDate", "dueDate", "isOnHold", "position"];
  for (const phase of proposed) {
    if (!phase.id) continue;
    const before = originals.get(phase.id);
    if (!before) continue;
    const values: Record<string, unknown> = phase;
    const originalValues: Record<string, unknown> = before;
    for (const field of phaseFields) {
      if (values[field] === undefined) continue;
      if (JSON.stringify(values[field]) === JSON.stringify(originalValues[field])) continue;
      assert(
        policy.permissions.update.includes(`phase.${field}`),
        "UNAUTHORIZED_FIELD_CHANGE",
        `Existing Phase ${phase.id} changed protected field ${field}`,
      );
    }
  }
}

function allowsReorder(policy: OperationPolicy, entityType: "TASK" | "PHASE"): boolean {
  return policy.operationPlan.some((operation) =>
    entityType === "TASK"
      ? operation.operation === "REORDER_TASK"
      : operation.operation === "REORDER_PHASE",
  );
}

function validateOrderingPreservation(
  original: AIProjectContext,
  proposed: TransformedProject,
  policy: OperationPolicy,
): void {
  const originalPhaseOrder = original.phases.map((phase) => phase.id);
  const proposedPhaseOrder = proposed.phases.flatMap((phase) =>
    phase.id === null ? [] : [phase.id],
  );
  if (!allowsReorder(policy, "PHASE")) {
    assert(
      JSON.stringify(originalPhaseOrder) === JSON.stringify(proposedPhaseOrder),
      "UNAUTHORIZED_REORDER",
      "Phase order can only change during a phase reorder operation",
    );
  }
  if (allowsReorder(policy, "TASK")) return;
  const originalById = new Map(original.tasks.map((task) => [task.id, task]));
  for (const phase of original.phases) {
    const oldOrder = original.tasks
      .filter((task) => task.phaseId === phase.id)
      .map((task) => task.id)
      .filter((id) => proposed.tasks.some((task) => task.id === id && task.phaseId === phase.id));
    const newOrder = proposed.tasks
      .filter(
        (task) =>
          task.id !== null &&
          task.phaseId === phase.id &&
          originalById.get(task.id)?.phaseId === phase.id,
      )
      .flatMap((task) => (task.id === null ? [] : [task.id]));
    assert(
      JSON.stringify(oldOrder) === JSON.stringify(newOrder),
      "UNAUTHORIZED_REORDER",
      `Task order in phase ${phase.id} can only change during a task reorder operation`,
    );
  }
}

function validateSplitDependencyPreservation(
  original: AIProjectContext,
  proposed: TransformedProject,
  policy: OperationPolicy,
): void {
  const splitMappings = policy.operationPlan
    .filter((operation) => operation.operation === "SPLIT_REPLACE")
    .flatMap((operation) => operation.replacementMappings ?? []);
  if (
    splitMappings.length === 0 ||
    policy.operationPlan.some((operation) => operation.operation === "UPDATE_DEPENDENCY")
  ) {
    return;
  }
  const finalRefs = new Map(
    splitMappings.map((mapping) => [
      mapping.originalTaskId,
      mapping.dependencyMapping.finalReplacementRef,
    ]),
  );
  for (const task of original.tasks) {
    if (splitMappings.some((mapping) => mapping.originalTaskId === task.id)) continue;
    const proposedTask = proposed.tasks.find((item) => item.id === task.id);
    if (!proposedTask) continue;
    const expected = task.dependencies.map((id) => finalRefs.get(id) ?? id);
    assert(
      JSON.stringify([...proposedTask.dependencies].sort()) ===
        JSON.stringify([...expected].sort()),
      "INVALID_SPLIT_REPLACEMENT",
      `Unrelated dependencies for task ${task.id} changed during replacement`,
    );
  }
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
    if (policy.recommendedPromptId === "organize-phases") {
      assert(
        false,
        "ORGANIZE_PHASE_IDENTITY_MISSING",
        `ORGANIZE_PHASES proposal must preserve existing Phase ${phase.id}`,
      );
    }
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
    dependencies: task.dependencies,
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
    dependencies: old.dependencies,
  };
  for (const [field, value] of Object.entries(values)) {
    if (JSON.stringify(value) === JSON.stringify(originalValues[field])) continue;
    const permission = `task.${field}`;
    const relationshipAllowed =
      (permission === "task.phaseId" &&
        policy.permissions.relationships.includes("task.phaseId")) ||
      (permission === "task.dependencies" &&
        policy.permissions.relationships.includes("task.dependencies"));
    assert(
      policy.permissions.update.includes(permission) || relationshipAllowed,
      "UNAUTHORIZED_FIELD_CHANGE",
      `Existing Task ${task.id ?? "unknown"} changed protected field ${field}`,
    );
  }
}

import { TaskStatus, type DomainTask, type TaskDependency } from "@repo/shared";

export type DependencyValidationErrorCode =
  | "SELF_DEPENDENCY"
  | "TASK_NOT_FOUND"
  | "CROSS_PROJECT_DEPENDENCY"
  | "DUPLICATE_DEPENDENCY"
  | "CIRCULAR_DEPENDENCY";

export type DependencyValidationResult = {
  valid: boolean;
  code?: DependencyValidationErrorCode;
  message?: string;
};

type DependencyEdge = Pick<TaskDependency, "taskId" | "dependsOnTaskId">;
type TaskRef = Pick<DomainTask, "id" | "projectId">;

export class DependencyCycleError extends Error {
  public constructor(public readonly taskIds: string[]) {
    super("Task dependencies contain a cycle");
    this.name = "DependencyCycleError";
  }
}

function buildDependencyGraph(taskIds: readonly string[], dependencies: readonly DependencyEdge[]) {
  const taskIdSet = new Set(taskIds);
  const dependents = new Map<string, string[]>();
  const indegree = new Map(taskIds.map((taskId) => [taskId, 0]));
  for (const dependency of dependencies) {
    if (!taskIdSet.has(dependency.taskId) || !taskIdSet.has(dependency.dependsOnTaskId)) continue;
    const taskDependents = dependents.get(dependency.dependsOnTaskId) ?? [];
    taskDependents.push(dependency.taskId);
    dependents.set(dependency.dependsOnTaskId, taskDependents);
    indegree.set(dependency.taskId, (indegree.get(dependency.taskId) ?? 0) + 1);
  }
  return { dependents, indegree };
}

function processReadyTasks(
  ready: string[],
  dependents: Map<string, string[]>,
  indegree: Map<string, number>,
): string[] {
  const orderedTaskIds: string[] = [];
  while (ready.length > 0) {
    const taskId = ready.shift();
    if (!taskId) continue;
    orderedTaskIds.push(taskId);
    for (const dependentId of dependents.get(taskId) ?? []) {
      const nextIndegree = (indegree.get(dependentId) ?? 0) - 1;
      indegree.set(dependentId, nextIndegree);
      if (nextIndegree === 0) ready.push(dependentId);
    }
  }
  return orderedTaskIds;
}

export function topologicalSortTaskIds(
  taskIds: readonly string[],
  dependencies: readonly DependencyEdge[],
): string[] {
  const { dependents, indegree } = buildDependencyGraph(taskIds, dependencies);
  const ready = taskIds.filter((taskId) => indegree.get(taskId) === 0);
  const orderedTaskIds = processReadyTasks(ready, dependents, indegree);

  if (orderedTaskIds.length !== taskIds.length) {
    throw new DependencyCycleError(taskIds.filter((taskId) => !orderedTaskIds.includes(taskId)));
  }
  return orderedTaskIds;
}

export function hasCircularDependency(
  taskId: string,
  dependsOnTaskId: string,
  existingDependencies: readonly DependencyEdge[],
): boolean {
  if (taskId === dependsOnTaskId) return true;
  const graph = new Map<string, string[]>();
  for (const edge of existingDependencies) {
    const targets = graph.get(edge.taskId) ?? [];
    targets.push(edge.dependsOnTaskId);
    graph.set(edge.taskId, targets);
  }
  return canReach(graph, dependsOnTaskId, taskId);
}

function canReach(graph: Map<string, string[]>, start: string, target: string): boolean {
  const visited = new Set<string>();
  const stack = [start];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || visited.has(current)) continue;
    if (current === target) return true;
    visited.add(current);
    for (const next of graph.get(current) ?? []) {
      if (!visited.has(next)) stack.push(next);
    }
  }
  return false;
}

export function validateTaskDependency({
  taskId,
  dependsOnTaskId,
  tasks,
  existingDependencies,
}: {
  taskId: string;
  dependsOnTaskId: string;
  tasks: readonly TaskRef[];
  existingDependencies: readonly DependencyEdge[];
}): DependencyValidationResult {
  if (taskId === dependsOnTaskId) {
    return { valid: false, code: "SELF_DEPENDENCY", message: "A task cannot depend on itself" };
  }
  const task = tasks.find((item) => item.id === taskId);
  const prerequisite = tasks.find((item) => item.id === dependsOnTaskId);
  if (!task || !prerequisite) {
    return { valid: false, code: "TASK_NOT_FOUND", message: "Both tasks must exist" };
  }
  if (task.projectId !== prerequisite.projectId) {
    return {
      valid: false,
      code: "CROSS_PROJECT_DEPENDENCY",
      message: "Dependencies must belong to the same project",
    };
  }
  if (
    existingDependencies.some(
      (edge) => edge.taskId === taskId && edge.dependsOnTaskId === dependsOnTaskId,
    )
  ) {
    return { valid: false, code: "DUPLICATE_DEPENDENCY", message: "Dependency already exists" };
  }
  if (hasCircularDependency(taskId, dependsOnTaskId, existingDependencies)) {
    return {
      valid: false,
      code: "CIRCULAR_DEPENDENCY",
      message: "Dependency would create a cycle",
    };
  }
  return { valid: true };
}

export function validateProjectReassignmentDependencies(
  taskId: string,
  targetProjectId: string,
  tasks: readonly TaskRef[],
  dependencies: readonly DependencyEdge[],
): { valid: boolean; conflictingTaskIds: string[] } {
  const taskById = new Map(tasks.map((item) => [item.id, item]));
  const conflictingTaskIds: string[] = [];
  for (const edge of dependencies) {
    if (edge.taskId === taskId) {
      const prerequisite = taskById.get(edge.dependsOnTaskId);
      if (prerequisite && prerequisite.projectId !== targetProjectId) {
        conflictingTaskIds.push(prerequisite.id);
      }
    } else if (edge.dependsOnTaskId === taskId) {
      const dependent = taskById.get(edge.taskId);
      if (dependent && dependent.projectId !== targetProjectId) {
        conflictingTaskIds.push(dependent.id);
      }
    }
  }
  return { valid: conflictingTaskIds.length === 0, conflictingTaskIds };
}

export function getBlockingTaskIds(
  taskId: string,
  dependencies: readonly DependencyEdge[],
  tasks: readonly Pick<DomainTask, "id" | "status">[],
): string[] {
  const taskById = new Map(tasks.map((item) => [item.id, item]));
  const blocking: string[] = [];
  for (const edge of dependencies) {
    if (edge.taskId !== taskId) continue;
    const prerequisite = taskById.get(edge.dependsOnTaskId);
    if (prerequisite && prerequisite.status !== TaskStatus.Completed)
      blocking.push(prerequisite.id);
  }
  return blocking;
}

export function isTaskBlocked(
  task: Pick<DomainTask, "id">,
  dependencies: readonly DependencyEdge[],
  tasks: readonly Pick<DomainTask, "id" | "status">[],
): boolean {
  return getBlockingTaskIds(task.id, dependencies, tasks).length > 0;
}

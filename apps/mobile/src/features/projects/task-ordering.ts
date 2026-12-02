import type { ApiPhase, ApiTask, ProjectPlan, TaskOrderGroup } from "./services/planning";

export type PlanReorderChange =
  { type: "phases"; phaseIds: string[] } | { type: "tasks"; groups: TaskOrderGroup[] };

function byPosition<T extends { position: number }>(a: T, b: T) {
  return a.position - b.position;
}

export function sortedPhases(phases: ApiPhase[]) {
  return [...phases].sort(byPosition);
}

export function tasksInPhase(tasks: ApiTask[], phaseId: string | null) {
  return tasks.filter((task) => (task.phaseId ?? null) === phaseId).sort(byPosition);
}

export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) {
    return items;
  }
  const next = [...items];
  const [moved] = next.splice(from, 1);
  if (moved !== undefined) next.splice(to, 0, moved);
  return next;
}

// Builds the groups to persist when a task is placed at targetIndex in targetPhaseId
export function buildTaskMoveGroups(
  tasks: ApiTask[],
  taskId: string,
  targetPhaseId: string | null,
  targetIndex?: number,
): TaskOrderGroup[] {
  const task = tasks.find((item) => item.id === taskId);
  if (!task) return [];
  const sourcePhaseId = task.phaseId ?? null;
  const sourceIds = tasksInPhase(tasks, sourcePhaseId)
    .map((item) => item.id)
    .filter((id) => id !== taskId);

  if (sourcePhaseId === targetPhaseId) {
    const ids = [...sourceIds];
    const index = targetIndex ?? ids.length;
    const original = tasksInPhase(tasks, sourcePhaseId).map((item) => item.id);
    ids.splice(Math.min(index, ids.length), 0, taskId);
    return original.join(",") === ids.join(",") ? [] : [{ phaseId: sourcePhaseId, taskIds: ids }];
  }

  const targetIds = tasksInPhase(tasks, targetPhaseId)
    .map((item) => item.id)
    .filter((id) => id !== taskId);
  targetIds.splice(Math.min(targetIndex ?? targetIds.length, targetIds.length), 0, taskId);
  return [
    { phaseId: sourcePhaseId, taskIds: sourceIds },
    { phaseId: targetPhaseId, taskIds: targetIds },
  ];
}

// Builds the groups for moving a task one step up (-1) or down (1) inside its phase
export function buildTaskStepGroups(
  tasks: ApiTask[],
  taskId: string,
  direction: -1 | 1,
): TaskOrderGroup[] {
  const task = tasks.find((item) => item.id === taskId);
  if (!task) return [];
  const phaseId = task.phaseId ?? null;
  const ids = tasksInPhase(tasks, phaseId).map((item) => item.id);
  const from = ids.indexOf(taskId);
  const reordered = moveItem(ids, from, from + direction);
  if (reordered === ids) return [];
  return [{ phaseId, taskIds: reordered }];
}

export function applyPhaseOrder(phases: ApiPhase[], phaseIds: string[]): ApiPhase[] {
  const positions = new Map(phaseIds.map((id, index) => [id, index]));
  return phases.map((phase) => ({
    ...phase,
    position: positions.get(phase.id) ?? phase.position,
  }));
}

// Mirrors the server: listed tasks get the group's phaseId and their index as position
export function applyTaskGroups(tasks: ApiTask[], groups: TaskOrderGroup[]): ApiTask[] {
  const placement = new Map<string, { phaseId: string | null; position: number }>();
  for (const group of groups) {
    group.taskIds.forEach((taskId, position) => {
      placement.set(taskId, { phaseId: group.phaseId, position });
    });
  }
  return tasks.map((task) => {
    const next = placement.get(task.id);
    return next ? { ...task, ...next } : task;
  });
}

export function applyPlanChange(plan: ProjectPlan, change: PlanReorderChange): ProjectPlan {
  if (change.type === "phases") {
    return { ...plan, phases: applyPhaseOrder(plan.phases, change.phaseIds) };
  }
  return { ...plan, tasks: applyTaskGroups(plan.tasks, change.groups) };
}

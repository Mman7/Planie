import { Priority, TaskStatus } from "@repo/shared";
import { taskStatusColors } from "@/constants/theme";
import type { ApiDependency, ApiTask } from "../../../services/planning";

export const KANBAN_COLUMN_WIDTH = 300;
export const KANBAN_COLUMN_GAP = 12;

export const KANBAN_STATUSES = Object.values(TaskStatus);

export type KanbanSort = "manual" | "dueDate" | "priority" | "title";

export interface KanbanFilters {
  priority: Priority | null;
  phaseId: string | null;
  overdueOnly: boolean;
  unassignedOnly: boolean;
}

const PRIORITY_RANK: Record<Priority, number> = {
  [Priority.Urgent]: 0,
  [Priority.High]: 1,
  [Priority.Medium]: 2,
  [Priority.Low]: 3,
};

export function statusLabel(status: TaskStatus) {
  return taskStatusColors[status].label;
}

export function isTaskOverdue(task: ApiTask, today: string) {
  return Boolean(
    task.dueDate &&
    task.status !== TaskStatus.Completed &&
    task.status !== TaskStatus.Cancelled &&
    task.dueDate < today,
  );
}

function taskMatchesFilters(task: ApiTask, query: string, filters: KanbanFilters, today: string) {
  const searchableText = `${task.title} ${task.description ?? ""}`.toLocaleLowerCase();
  const checks = [
    !query || searchableText.includes(query),
    !filters.priority || task.priority === filters.priority,
    !filters.phaseId || task.phaseId === filters.phaseId,
    !filters.overdueOnly || isTaskOverdue(task, today),
    !filters.unassignedOnly || !task.assigneeId,
  ];
  return checks.every(Boolean);
}

export function filterKanbanTasks(
  tasks: ApiTask[],
  search: string,
  filters: KanbanFilters,
  today: string,
) {
  const query = search.trim().toLocaleLowerCase();
  return tasks.filter((task) => taskMatchesFilters(task, query, filters, today));
}

export function sortKanbanTasks(tasks: ApiTask[], sort: KanbanSort) {
  return [...tasks].sort((left, right) => {
    if (sort === "dueDate")
      return (left.dueDate ?? "9999-12-31").localeCompare(right.dueDate ?? "9999-12-31");
    if (sort === "priority") return PRIORITY_RANK[left.priority] - PRIORITY_RANK[right.priority];
    if (sort === "title") return left.title.localeCompare(right.title);
    return left.position - right.position;
  });
}

export function kanbanDestinationIndex(contentX: number, columnCount = KANBAN_STATUSES.length) {
  const rawIndex = Math.floor(
    (contentX + KANBAN_COLUMN_GAP / 2) / (KANBAN_COLUMN_WIDTH + KANBAN_COLUMN_GAP),
  );
  return Math.max(0, Math.min(columnCount - 1, rawIndex));
}

export function getBlockedTaskIds(tasks: ApiTask[], dependencies: ApiDependency[]) {
  const statusById = new Map(tasks.map((task) => [task.id, task.status]));
  return new Set(
    dependencies
      .filter((dependency) => statusById.get(dependency.dependsOnTaskId) !== TaskStatus.Completed)
      .map((dependency) => dependency.taskId),
  );
}

export interface CardLayout {
  y: number;
  height: number;
}

export function calculateKanbanInsertIndex({
  tasks,
  status,
  draggedTaskId,
  absoluteY,
  layouts,
}: {
  tasks: ApiTask[];
  status: TaskStatus;
  draggedTaskId: string;
  absoluteY: number;
  layouts: Map<string, CardLayout>;
}) {
  const destinationTasks = tasks
    .filter((task) => task.status === status && task.id !== draggedTaskId)
    .sort((left, right) => left.position - right.position);

  for (let index = 0; index < destinationTasks.length; index += 1) {
    const layout = layouts.get(destinationTasks[index].id);
    if (layout && absoluteY < layout.y + layout.height / 2) return index;
  }
  return destinationTasks.length;
}

export function summarizeKanbanTasks(tasks: ApiTask[], today: string) {
  return {
    total: tasks.length,
    completed: tasks.filter((task) => task.status === TaskStatus.Completed).length,
    inProgress: tasks.filter((task) => task.status === TaskStatus.InProgress).length,
    overdue: tasks.filter((task) => isTaskOverdue(task, today)).length,
  };
}

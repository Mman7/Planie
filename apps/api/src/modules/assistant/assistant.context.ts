import { calculateProjectProgress, TaskStatus } from "@repo/shared";
import { z } from "zod";
import type { loadProjectSnapshot, ProjectSnapshot } from "../planning/project-snapshot.repository";

const taskStatus = z.enum(TaskStatus);

export type ProjectLoader = (
  ownerId: string,
  projectId: string,
) => ReturnType<typeof loadProjectSnapshot>;
export type ProjectRecord = ProjectSnapshot;
type ProjectTask = ProjectRecord["tasks"][number];

const LIST_LIMIT = 12;
const QUERY_STOP_WORDS = new Set([
  "what",
  "with",
  "this",
  "that",
  "task",
  "tasks",
  "phase",
  "project",
]);

function keywords(query: string) {
  return [...new Set(query.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu))]
    .filter((word) => !QUERY_STOP_WORDS.has(word))
    .slice(0, 30);
}

function taskScore(task: ProjectTask, words: string[], focus: string) {
  const title = task.title.toLowerCase();
  const description = task.description?.toLowerCase() ?? "";
  const matches = words.reduce((sum, word) => {
    return sum + Number(title.includes(word)) * 4 + Number(description.includes(word));
  }, 0);
  return (
    matches +
    Number(focus.includes(task.id)) * 100 +
    Number(taskStatus.parse(task.status) === TaskStatus.InProgress)
  );
}

export function taskDetails(record: ProjectRecord, task: ProjectTask) {
  return {
    id: task.id,
    phaseId: task.phaseId,
    title: task.title.slice(0, 300),
    description: task.description?.slice(0, 400),
    status: task.status,
    priority: task.priority,
    startDate: task.startDate,
    dueDate: task.dueDate,
    estimatedMinutes: task.estimatedMinutes,
    dependencies: record.dependencies
      .filter(({ taskId }) => taskId === task.id)
      .slice(0, 20)
      .map(({ dependsOnTaskId }) => dependsOnTaskId),
  };
}

export function relevantTasks(record: ProjectRecord, query: string, offset = 0) {
  const words = keywords(query);
  const tasks = record.tasks
    .map((task) => ({ task, score: taskScore(task, words, query) }))
    .sort((a, b) => b.score - a.score || a.task.id.localeCompare(b.task.id));
  return {
    total: tasks.length,
    nextOffset: offset + LIST_LIMIT < tasks.length ? offset + LIST_LIMIT : null,
    items: tasks.slice(offset, offset + LIST_LIMIT).map(({ task }) => taskDetails(record, task)),
  };
}

function isOpen(task: ProjectTask) {
  const status = taskStatus.parse(task.status);
  return status !== TaskStatus.Completed && status !== TaskStatus.Cancelled;
}

export function projectMetrics(record: ProjectRecord, today: string) {
  const open = record.tasks.filter(isOpen);
  const completed = record.tasks.filter(
    (task) => taskStatus.parse(task.status) === TaskStatus.Completed,
  ).length;
  const blocked = blockedTasks(record);
  return {
    asOf: today,
    total: record.tasks.length,
    progress: calculateProjectProgress(
      record.tasks.map(({ status }) => ({ status: taskStatus.parse(status) })),
    ),
    completed,
    incomplete: open.length,
    cancelled: record.tasks.length - completed - open.length,
    overdue: open.filter(({ dueDate }) => dueDate && dueDate < today).length,
    unscheduled: open.filter(({ startDate, dueDate }) => !startDate || !dueDate).length,
    blocked: blocked.length,
    scheduleConflicts: conflictingDependencies(record).length,
    estimatedMinutesRemaining: open.reduce((sum, task) => sum + (task.estimatedMinutes ?? 0), 0),
  };
}

export function blockedTasks(record: ProjectRecord) {
  const completed = new Set(
    record.tasks
      .filter(({ status }) => taskStatus.parse(status) === TaskStatus.Completed)
      .map(({ id }) => id),
  );
  const taskMap = new Map(record.tasks.filter(isOpen).map((task) => [task.id, task]));
  const blocked = new Map<string, string[]>();
  for (const { taskId, dependsOnTaskId } of record.dependencies) {
    if (taskMap.has(taskId) && !completed.has(dependsOnTaskId)) {
      const prerequisites = blocked.get(taskId) ?? [];
      prerequisites.push(dependsOnTaskId);
      blocked.set(taskId, prerequisites);
    }
  }
  return [...blocked].map(([id, prerequisites]) => ({
    id,
    title: taskMap.get(id)?.title,
    prerequisites: prerequisites.slice(0, 20),
  }));
}

export function upcomingDeadlines(record: ProjectRecord, today: string) {
  return record.tasks
    .filter((task) => isOpen(task) && task.dueDate && task.dueDate >= today)
    .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""))
    .slice(0, LIST_LIMIT)
    .map((task) => taskDetails(record, task));
}

export function phaseDetails(record: ProjectRecord, phase: ProjectRecord["phases"][number]) {
  const tasks = record.tasks.filter((task) => task.phaseId === phase.id);
  return {
    id: phase.id,
    name: phase.name,
    description: phase.description?.slice(0, 300),
    startDate: phase.startDate,
    dueDate: phase.endDate,
    isOnHold: phase.isOnHold,
    incomplete: tasks.filter(isOpen).length,
    progress: calculateProjectProgress(
      tasks.map(({ status }) => ({ status: taskStatus.parse(status) })),
    ),
  };
}

function conflictingDependencies(record: ProjectRecord) {
  const tasks = new Map(record.tasks.map((task) => [task.id, task]));
  return record.dependencies.flatMap(({ taskId, dependsOnTaskId }) => {
    const task = tasks.get(taskId);
    const prerequisite = tasks.get(dependsOnTaskId);
    if (
      !task?.startDate ||
      !prerequisite?.dueDate ||
      task.startDate >= prerequisite.dueDate ||
      !isOpen(task)
    ) {
      return [];
    }
    return [
      {
        task: task.title,
        startDate: task.startDate,
        prerequisite: prerequisite.title,
        prerequisiteDueDate: prerequisite.dueDate,
      },
    ];
  });
}

export function projectRisks(record: ProjectRecord, today: string) {
  const overdue = record.tasks.filter(
    (task) => isOpen(task) && task.dueDate && task.dueDate < today,
  );
  const workByPhase = new Map<string | null, number>();
  for (const task of record.tasks.filter(isOpen)) {
    workByPhase.set(
      task.phaseId,
      (workByPhase.get(task.phaseId) ?? 0) + (task.estimatedMinutes ?? 0),
    );
  }
  const phaseNames = new Map(record.phases.map(({ id, name }) => [id, name]));
  return {
    metrics: projectMetrics(record, today),
    overdueTasks: overdue.slice(0, LIST_LIMIT).map((task) => taskDetails(record, task)),
    dependencyConflicts: conflictingDependencies(record).slice(0, LIST_LIMIT),
    workloadByPhase: [...workByPhase]
      .sort((a, b) => b[1] - a[1])
      .slice(0, LIST_LIMIT)
      .map(([id, estimatedMinutes]) => ({
        phase: id ? phaseNames.get(id) : "Unassigned",
        estimatedMinutes,
      })),
  };
}

export function overview(record: ProjectRecord) {
  const { name, description, status, priority, startDate, dueDate } = record.project;
  const milestones = record.milestones
    .slice(0, LIST_LIMIT)
    .map(({ title, dueDate, status }) => ({ title: title.slice(0, 200), dueDate, status }));
  return {
    name,
    description: description?.slice(0, 1800),
    status,
    priority,
    startDate,
    dueDate,
    milestones,
    phaseCount: record.phases.length,
    phases: record.phases.slice(0, LIST_LIMIT).map((phase) => phaseDetails(record, phase)),
  };
}

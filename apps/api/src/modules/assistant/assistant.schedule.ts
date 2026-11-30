import {
  calculateTaskDueDate,
  DependencyCycleError,
  topologicalSortTaskIds,
} from "@repo/scheduling-engine";
import { validateDateRange } from "@repo/shared";
import { ConflictError } from "../../lib/errors";
import type { ProjectDelta, TaskRow } from "../planning/project-planning.types";
import type { ProjectRecord } from "./assistant.context";
import type { WorkingTime } from "./assistant.actions.validation";

const DEFAULT_WORKING_TIME: WorkingTime = {
  workingDays: [1, 2, 3, 4, 5],
  startTime: "09:00",
  endTime: "17:00",
  breakEnabled: false,
  breakStart: null,
  breakEnd: null,
};

function calculatedDueDate(task: TaskRow, workingTime = DEFAULT_WORKING_TIME) {
  if (!task.startDate || task.estimatedMinutes === null) {
    throw new ConflictError(
      "SCHEDULE_INPUT",
      "A start date and estimate are required to calculate a task deadline.",
    );
  }
  try {
    return calculateTaskDueDate(task.startDate, task.estimatedMinutes, workingTime);
  } catch {
    throw new ConflictError(
      "SCHEDULE_INPUT",
      "The task dates or working time settings are invalid.",
    );
  }
}

function finalDependencies(record: ProjectRecord, delta: ProjectDelta) {
  const replaced = new Set(
    delta.tasks
      .filter((change) => change.dependencies !== undefined || !change.after)
      .map((change) => change.before?.id),
  );
  const deleted = new Set(
    delta.tasks.filter((change) => !change.after).map((change) => change.before?.id),
  );
  return [
    ...record.dependencies.filter(
      (edge) => !replaced.has(edge.taskId) && !deleted.has(edge.dependsOnTaskId),
    ),
    ...delta.tasks.flatMap(({ after, dependencies }) =>
      after && dependencies
        ? dependencies.map((dependsOnTaskId) => ({ taskId: after.id, dependsOnTaskId }))
        : [],
    ),
  ];
}

function finalTasks(record: ProjectRecord, delta: ProjectDelta) {
  const taskMap = new Map(record.tasks.map((task) => [task.id, task]));
  for (const { before, after } of delta.tasks) {
    if (before) {
      taskMap.delete(before.id);
    }
    if (after) {
      taskMap.set(after.id, after);
    }
  }
  return taskMap;
}

function orderedTasks(taskMap: Map<string, TaskRow>, edges: ReturnType<typeof finalDependencies>) {
  if (
    edges.some(
      ({ taskId, dependsOnTaskId }) => !taskMap.has(taskId) || !taskMap.has(dependsOnTaskId),
    )
  ) {
    throw new ConflictError(
      "INVALID_DEPENDENCY",
      "Every prerequisite must belong to this project and remain in the plan.",
    );
  }
  try {
    return topologicalSortTaskIds([...taskMap.keys()], edges);
  } catch (error) {
    if (!(error instanceof DependencyCycleError)) {
      throw error;
    }
    throw new ConflictError(
      "CIRCULAR_DEPENDENCY",
      "The proposal creates a circular task dependency.",
    );
  }
}

function startAfterPrerequisites(
  task: TaskRow,
  prerequisites: string[],
  tasks: Map<string, TaskRow>,
) {
  return prerequisites.reduce((start, id) => {
    const due = tasks.get(id)?.dueDate;
    return start && due && due > start ? due : start;
  }, task.startDate);
}

export function validateSchedule(
  record: ProjectRecord,
  delta: ProjectDelta,
  workingTime?: WorkingTime,
) {
  const tasks = finalTasks(record, delta);
  const edges = finalDependencies(record, delta);
  const order = orderedTasks(tasks, edges);
  const calculated = new Map(
    delta.tasks
      .filter((change) => change.calculateDueDate && change.after)
      .map((change) => [change.after?.id, change.after]),
  );
  if (!calculated.size) {
    return;
  }
  const prereqs = new Map<string, string[]>();
  for (const edge of edges) {
    const previous = prereqs.get(edge.taskId) ?? [];
    previous.push(edge.dependsOnTaskId);
    prereqs.set(edge.taskId, previous);
  }
  for (const id of order) {
    const task = calculated.get(id);
    if (!task) {
      continue;
    }
    task.startDate = startAfterPrerequisites(task, prereqs.get(id) ?? [], tasks);
    task.dueDate = calculatedDueDate(task, workingTime);
    requireTaskDates(task);
  }
}

export function requireTaskDates(task: TaskRow) {
  const result = validateDateRange(task.startDate, task.dueDate);
  if (!result.valid) {
    throw new ConflictError("INVALID_TASK_DATES", "The task dates are invalid or out of order.");
  }
}

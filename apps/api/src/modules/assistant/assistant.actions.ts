import { taskStatusSchema } from "../planning/planning.validation";
import { isProjectArchived, Priority, TaskStatus, validatePhaseDateRange } from "@repo/shared";
import { ConflictError, ForbiddenError } from "../../lib/errors";
import type {
  PhaseChange,
  PhaseRow,
  ProjectDelta,
  TaskChange,
  TaskRow,
} from "../planning/project-planning.types";
import type { Operation, ProposalInput, WorkingTime } from "./assistant.actions.validation";
import type { ProjectRecord } from "./assistant.context";
import { requireTaskDates, validateSchedule } from "./assistant.schedule";

type TaskOperation = Extract<Operation, { kind: "create_task" | "update_task" | "delete_task" }>;
type PhaseOperation = Exclude<Operation, TaskOperation>;
const TASK_FIELDS = [
  "title",
  "description",
  "phaseId",
  "status",
  "priority",
  "estimatedMinutes",
  "startDate",
  "dueDate",
] as const;
const PHASE_FIELDS = ["name", "description", "startDate", "endDate", "isOnHold"] as const;

function newTask(projectId: string, position: number, now: Date): TaskRow {
  return {
    id: crypto.randomUUID(),
    projectId,
    title: "",
    description: null,
    phaseId: null,
    assigneeId: null,
    status: TaskStatus.Todo,
    priority: Priority.Medium,
    estimatedMinutes: null,
    actualMinutes: null,
    startDate: null,
    dueDate: null,
    position,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

function newPhase(projectId: string, position: number, now: Date): PhaseRow {
  return {
    id: crypto.randomUUID(),
    projectId,
    name: "",
    description: null,
    position,
    startDate: null,
    endDate: null,
    isOnHold: false,
    createdAt: now,
    updatedAt: now,
  };
}

interface ChangeContext {
  record: ProjectRecord;
  now: Date;
  position: number;
}

function existingStatus(status: string) {
  return taskStatusSchema.parse(status);
}

function applyTaskFields(
  task: TaskRow,
  fields: Exclude<TaskOperation, { kind: "delete_task" }>["fields"],
  context: ChangeContext,
) {
  const { dependencies, calculateDueDate, ...patch } = fields;
  const after = { ...task, ...patch, updatedAt: context.now };
  if (after.phaseId && !context.record.phases.some(({ id }) => id === after.phaseId)) {
    throw new ConflictError("INVALID_PHASE", "The task phase must belong to this project.");
  }
  if (patch.status) {
    const previousCompletion =
      existingStatus(task.status) === TaskStatus.Completed ? task.completedAt : null;
    after.completedAt =
      patch.status === TaskStatus.Completed ? (previousCompletion ?? context.now) : null;
  }
  if (!calculateDueDate) {
    requireTaskDates(after);
  }
  if (dependencies && new Set(dependencies).size !== dependencies.length) {
    throw new ConflictError(
      "DUPLICATE_DEPENDENCY",
      "The task lists the same prerequisite more than once.",
    );
  }
  return { after, dependencies, calculateDueDate };
}

function taskChange(operation: TaskOperation, context: ChangeContext): TaskChange {
  const before =
    "id" in operation ? context.record.tasks.find(({ id }) => id === operation.id) : undefined;
  if ("id" in operation && !before) {
    throw new ConflictError("INVALID_TASK", "The task must belong to this project.");
  }
  if (operation.kind === "delete_task") {
    return { before };
  }
  const task = before ?? newTask(context.record.project.id, context.position, context.now);
  return { before, ...applyTaskFields(task, operation.fields, context) };
}

function phaseChange(operation: PhaseOperation, context: ChangeContext): PhaseChange {
  const before =
    "id" in operation ? context.record.phases.find(({ id }) => id === operation.id) : undefined;
  if ("id" in operation && !before) {
    throw new ConflictError("INVALID_PHASE", "The phase must belong to this project.");
  }
  const phase = before ?? newPhase(context.record.project.id, context.position, context.now);
  const { dueDate, ...fields } = operation.fields;
  const after = {
    ...phase,
    ...fields,
    endDate: dueDate === undefined ? phase.endDate : dueDate,
    updatedAt: context.now,
  };
  if (!validatePhaseDateRange(after.startDate, after.endDate).valid) {
    throw new ConflictError("INVALID_PHASE_DATES", "The phase dates are invalid or out of order.");
  }
  return { before, after };
}

function isPhaseOperation(operation: Operation): operation is PhaseOperation {
  return operation.kind === "create_phase" || operation.kind === "update_phase";
}

export function buildProjectDelta(
  record: ProjectRecord,
  input: ProposalInput,
  workingTime?: WorkingTime,
): ProjectDelta {
  if (record.project.accessRole === "VIEWER")
    throw new ForbiddenError("Viewers cannot change the plan");
  if (isProjectArchived(record.project.status))
    throw new ConflictError("PROJECT_ARCHIVED", "Restore the project before editing it");
  const ids = input.operations.flatMap((operation) => ("id" in operation ? [operation.id] : []));
  if (new Set(ids).size !== ids.length) {
    throw new ConflictError(
      "DUPLICATE_ACTION_TARGET",
      "Combine all changes to the same item into a single operation.",
    );
  }
  const delta: ProjectDelta = { tasks: [], phases: [] };
  const context = { record, now: new Date() };
  let taskPosition = record.tasks.reduce((max, task) => Math.max(max, task.position), -1) + 1;
  let phasePosition = record.phases.reduce((max, phase) => Math.max(max, phase.position), -1) + 1;
  for (const operation of input.operations) {
    if (isPhaseOperation(operation)) {
      delta.phases.push(phaseChange(operation, { ...context, position: phasePosition++ }));
    } else {
      delta.tasks.push(taskChange(operation, { ...context, position: taskPosition++ }));
    }
  }
  validateSchedule(record, delta, workingTime);
  return delta;
}

function changedFields<T extends object>(
  before: T | undefined,
  after: T,
  fields: readonly (keyof T & string)[],
): Record<string, unknown> {
  return Object.fromEntries(
    fields
      .filter((field) => before?.[field] !== after[field])
      .map((field) => [field, after[field]]),
  );
}

function taskPreview(change: TaskChange, record: ProjectRecord) {
  const { before, after, dependencies } = change;
  if (!after) {
    return {
      kind: "Delete task",
      name: before?.title,
      completed: before && existingStatus(before.status) === TaskStatus.Completed,
      fields: {},
    };
  }
  const fields = changedFields(before, after, TASK_FIELDS);
  if ("phaseId" in fields) {
    fields.phase = record.phases.find(({ id }) => id === after.phaseId)?.name ?? null;
    delete fields.phaseId;
  }
  if (dependencies) {
    const titles = new Map(record.tasks.map(({ id, title }) => [id, title]));
    fields.dependencies = dependencies.map((id) => titles.get(id) ?? id);
  }
  return { kind: before ? "Update task" : "Create task", name: after.title, fields };
}

export function previewChanges(delta: ProjectDelta, record: ProjectRecord) {
  return [
    ...delta.phases.map(({ before, after }) => ({
      kind: before ? "Update phase" : "Create phase",
      name: after.name,
      fields: changedFields(before, after, PHASE_FIELDS),
    })),
    ...delta.tasks.map((change) => taskPreview(change, record)),
  ];
}

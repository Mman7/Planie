export { readEventStream } from "./event-stream";
import { PhaseStatus } from "./domain/phase/phase-status-values";
import { TaskStatus } from "./domain/task/task-status";

export { PhaseStatus, TaskStatus };

export enum ProjectStatus {
  Planning = "PLANNING",
  Active = "ACTIVE",
  OnHold = "ON_HOLD",
  Completed = "COMPLETED",
  Archived = "ARCHIVED",
}

export type ProjectMemberRole = "EDITOR" | "VIEWER";
export type ProjectRole = "OWNER" | ProjectMemberRole;

export function isProjectArchived(status: string): boolean {
  const archived: string = ProjectStatus.Archived;
  return status === archived;
}

export enum Priority {
  Low = "LOW",
  Medium = "MEDIUM",
  High = "HIGH",
  Urgent = "URGENT",
}

export type PhaseComputedStatus =
  PhaseStatus.NotStarted | PhaseStatus.InProgress | PhaseStatus.Completed;

export type TaskDependency = {
  id: string;
  taskId: string;
  dependsOnTaskId: string;
  createdAt: string;
};

export type DomainTask = {
  id: string;
  projectId: string;
  phaseId: string | null;
  status: TaskStatus;
  startDate: string | null;
  dueDate: string | null;
};

export type DomainPhase = {
  id: string;
  projectId: string;
  startDate: string | null;
  dueDate: string | null;
  isOnHold: boolean;
};

export * from "./domain/task/task-progress";
export * from "./domain/task/task-date-validation";
export * from "./domain/phase/phase-progress";
export * from "./domain/phase/phase-status";
export * from "./domain/phase/phase-date-validation";
export * from "./domain/project/project-progress";

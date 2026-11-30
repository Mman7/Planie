import { request } from "./api";

interface TimeEntryScope {
  projectId: string;
  taskId: string;
}

interface TimeEntryInput {
  date: string;
  minutes: number;
}

export interface TimeEntry extends TimeEntryInput {
  id: string;
  userId: string | null;
}

export interface TaskTimeLog {
  entries: TimeEntry[];
  totalMinutes: number;
}

function path({ projectId, taskId }: TimeEntryScope) {
  return `/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/time-entries`;
}

export function getTimeLog(scope: TimeEntryScope) {
  return request<TaskTimeLog>(path(scope));
}

export function createTimeEntry(scope: TimeEntryScope, input: TimeEntryInput) {
  return request<TimeEntry>(path(scope), { method: "POST", body: JSON.stringify(input) });
}

export function deleteTimeEntry(scope: TimeEntryScope, id: string) {
  return request<{ id: string }>(`${path(scope)}/${encodeURIComponent(id)}`, { method: "DELETE" });
}

import { request } from "./api";

interface LabelScope {
  projectId: string;
  taskId: string;
}

interface LabelInput {
  name: string;
  color: string;
}

export interface TaskLabel extends LabelInput {
  id: string;
  applied: boolean;
}

function path({ projectId, taskId }: LabelScope) {
  return `/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/labels`;
}

export function listLabels(scope: LabelScope) {
  return request<TaskLabel[]>(path(scope));
}

export function createLabel(scope: LabelScope, input: LabelInput) {
  return request<LabelInput & { id: string }>(path(scope), {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function setLabelApplied(scope: LabelScope, id: string, applied: boolean) {
  return request<TaskLabel[]>(`${path(scope)}/${encodeURIComponent(id)}`, {
    method: applied ? "PUT" : "DELETE",
  });
}

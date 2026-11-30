import { request } from "./api";

interface CommentScope {
  projectId: string;
  taskId: string;
}

export interface TaskComment {
  id: string;
  userId: string;
  author: string;
  content: string;
  createdAt: string;
}

function path({ projectId, taskId }: CommentScope, id?: string) {
  const base = `/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/comments`;
  return id ? `${base}/${encodeURIComponent(id)}` : base;
}

export function listComments(scope: CommentScope) {
  return request<TaskComment[]>(path(scope));
}

export function saveComment(scope: CommentScope, content: string, id?: string) {
  return request<{ id: string }>(path(scope, id), {
    method: id ? "PATCH" : "POST",
    body: JSON.stringify({ content }),
  });
}

export function deleteComment(scope: CommentScope, id: string) {
  return request<{ id: string }>(path(scope, id), { method: "DELETE" });
}

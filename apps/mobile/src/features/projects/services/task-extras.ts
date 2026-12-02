import { z } from "zod";
import { ProjectRole } from "@/constants/enums";
import { authedRequest, authedVoidRequest } from "@/lib/api/authed";

const commentSchema = z.object({
  id: z.string(),
  userId: z.string(),
  author: z.string(),
  content: z.string(),
  createdAt: z.string(),
});

const labelSchema = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string(),
  applied: z.boolean(),
});

const timeEntrySchema = z.object({
  id: z.string(),
  userId: z.string().nullable(),
  date: z.string(),
  minutes: z.number(),
});

const timeLogSchema = z.object({
  entries: z.array(timeEntrySchema),
  totalMinutes: z.number(),
});

const memberSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.enum(ProjectRole),
});

export type TaskComment = z.infer<typeof commentSchema>;
export type TaskLabel = z.infer<typeof labelSchema>;
export type TimeEntry = z.infer<typeof timeEntrySchema>;
export type TaskTimeLog = z.infer<typeof timeLogSchema>;
export type ProjectMember = z.infer<typeof memberSchema>;

function taskBase(projectId: string, taskId: string) {
  return `/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}` as const;
}

export async function listComments(projectId: string, taskId: string, signal?: AbortSignal) {
  return authedRequest(`${taskBase(projectId, taskId)}/comments`, z.array(commentSchema), {
    signal,
  });
}

export async function addComment(projectId: string, taskId: string, content: string) {
  return authedRequest(`${taskBase(projectId, taskId)}/comments`, z.object({ id: z.string() }), {
    method: "POST",
    body: { content },
  });
}

export async function deleteComment(projectId: string, taskId: string, commentId: string) {
  return authedRequest(
    `${taskBase(projectId, taskId)}/comments/${encodeURIComponent(commentId)}`,
    z.object({ id: z.string() }),
    { method: "DELETE" },
  );
}

export async function listLabels(projectId: string, taskId: string, signal?: AbortSignal) {
  return authedRequest(`${taskBase(projectId, taskId)}/labels`, z.array(labelSchema), { signal });
}

export async function createLabel(
  projectId: string,
  taskId: string,
  input: { name: string; color: string },
) {
  return authedRequest(
    `${taskBase(projectId, taskId)}/labels`,
    z.object({ id: z.string(), name: z.string(), color: z.string() }),
    { method: "POST", body: input },
  );
}

export async function setLabelApplied(
  projectId: string,
  taskId: string,
  labelId: string,
  applied: boolean,
) {
  return authedRequest(
    `${taskBase(projectId, taskId)}/labels/${encodeURIComponent(labelId)}`,
    z.array(labelSchema),
    { method: applied ? "PUT" : "DELETE" },
  );
}

export async function getTimeLog(projectId: string, taskId: string, signal?: AbortSignal) {
  return authedRequest(`${taskBase(projectId, taskId)}/time-entries`, timeLogSchema, { signal });
}

export async function createTimeEntry(
  projectId: string,
  taskId: string,
  input: { date: string; minutes: number },
) {
  return authedRequest(`${taskBase(projectId, taskId)}/time-entries`, timeEntrySchema, {
    method: "POST",
    body: input,
  });
}

export async function deleteTimeEntry(projectId: string, taskId: string, entryId: string) {
  return authedRequest(
    `${taskBase(projectId, taskId)}/time-entries/${encodeURIComponent(entryId)}`,
    z.object({ id: z.string() }),
    { method: "DELETE" },
  );
}

export async function listMembers(projectId: string, signal?: AbortSignal) {
  return authedRequest(
    `/api/projects/${encodeURIComponent(projectId)}/members`,
    z.array(memberSchema),
    { signal },
  );
}

export async function createInvitation(projectId: string, role: ProjectRole) {
  return authedRequest(
    `/api/projects/${encodeURIComponent(projectId)}/invitations`,
    z.object({ token: z.string(), expiresAt: z.string() }),
    { method: "POST", body: { role } },
  );
}

export async function updateMemberRole(projectId: string, userId: string, role: ProjectRole) {
  return authedVoidRequest(
    `/api/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}`,
    { method: "PATCH", body: { role } },
  );
}

export async function removeMember(projectId: string, userId: string) {
  return authedVoidRequest(
    `/api/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}`,
    { method: "DELETE" },
  );
}

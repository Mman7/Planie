import type { ProjectMemberRole, ProjectRole } from "@repo/shared";
import { request } from "./api";

export interface ProjectMember {
  id: string;
  name: string;
  role: ProjectRole;
}

function path(projectId: string) {
  return `/api/projects/${encodeURIComponent(projectId)}`;
}

export function listMembers(projectId: string) {
  return request<ProjectMember[]>(`${path(projectId)}/members`);
}

export function createInvitation(projectId: string, role: ProjectMemberRole) {
  return request<{ token: string; expiresAt: string }>(`${path(projectId)}/invitations`, {
    method: "POST",
    body: JSON.stringify({ role }),
  });
}

export function acceptInvitation(token: string) {
  return request<{ projectId: string }>(`/api/invitations/${encodeURIComponent(token)}/accept`, {
    method: "POST",
  });
}

export function revokeInvitation(projectId: string, token: string) {
  return request(`${path(projectId)}/invitations/${encodeURIComponent(token)}`, {
    method: "DELETE",
  });
}

export function updateMember(projectId: string, userId: string, role: ProjectMemberRole) {
  return request(`${path(projectId)}/members/${encodeURIComponent(userId)}`, {
    method: "PATCH",
    body: JSON.stringify({ role }),
  });
}

export function removeMember(projectId: string, userId: string) {
  return request(`${path(projectId)}/members/${encodeURIComponent(userId)}`, { method: "DELETE" });
}

export function transferProject(projectId: string, userId: string) {
  return request(`${path(projectId)}/members/${encodeURIComponent(userId)}/transfer`, {
    method: "POST",
  });
}

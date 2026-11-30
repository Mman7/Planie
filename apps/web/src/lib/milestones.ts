import { request } from "./api";

export interface MilestoneInput {
  title: string;
  description: string | null;
  dueDate: string;
}

export interface Milestone extends MilestoneInput {
  id: string;
  status: "PENDING" | "COMPLETED";
}

function path(projectId: string, milestoneId?: string) {
  const project = `/api/projects/${encodeURIComponent(projectId)}/milestones`;
  return milestoneId ? `${project}/${encodeURIComponent(milestoneId)}` : project;
}

export function listMilestones(projectId: string) {
  return request<Milestone[]>(path(projectId));
}

export function createMilestone(projectId: string, input: MilestoneInput) {
  return request<Milestone>(path(projectId), { method: "POST", body: JSON.stringify(input) });
}

export function updateMilestone(
  projectId: string,
  id: string,
  input: Partial<Omit<Milestone, "id">>,
) {
  return request<Milestone>(path(projectId, id), { method: "PATCH", body: JSON.stringify(input) });
}

export function deleteMilestone(projectId: string, id: string) {
  return request<{ id: string }>(path(projectId, id), { method: "DELETE" });
}

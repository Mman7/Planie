import { request } from "./api";

export interface ProjectTemplate {
  id: string;
  name: string;
  description: string | null;
  taskCount: number;
  builtIn: boolean;
}

const TEMPLATES = "/api/templates";

export function listTemplates() {
  return request<ProjectTemplate[]>(TEMPLATES);
}

export function saveTemplate(projectId: string, name: string) {
  return request<{ id: string }>(TEMPLATES, {
    method: "POST",
    body: JSON.stringify({ projectId, name }),
  });
}

export function createFromTemplate(id: string) {
  return request<{ id: string }>(`${TEMPLATES}/${encodeURIComponent(id)}/projects`, {
    method: "POST",
    body: "{}",
  });
}

export function deleteTemplate(id: string) {
  return request<{ id: string }>(`${TEMPLATES}/${encodeURIComponent(id)}`, { method: "DELETE" });
}

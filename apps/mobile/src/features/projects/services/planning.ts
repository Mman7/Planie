import { Priority, TaskStatus } from "@repo/shared";
import { z } from "zod";
import { MilestoneStatus } from "@/constants/enums";
import { authedRequest, authedVoidRequest } from "@/lib/api/authed";

export const apiPhaseSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  position: z.number(),
  startDate: z.string().nullable(),
  dueDate: z.string().nullable().optional(),
  endDate: z.string().nullable(),
  isOnHold: z.boolean().optional(),
});

export const apiTaskSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  phaseId: z.string().nullable(),
  assigneeId: z.string().nullable(),
  assigneeName: z.string().nullable().optional(),
  title: z.string(),
  description: z.string().nullable(),
  status: z.enum(TaskStatus),
  priority: z.enum(Priority),
  startDate: z.string().nullable(),
  dueDate: z.string().nullable(),
  position: z.number(),
  estimatedMinutes: z.number().nullable(),
  completedAt: z.union([z.string(), z.number()]).nullable(),
});

export const apiDependencySchema = z.object({
  id: z.string(),
  taskId: z.string(),
  dependsOnTaskId: z.string(),
  createdAt: z.union([z.string(), z.number()]),
});

export const milestoneSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  dueDate: z.string(),
  status: z.enum(MilestoneStatus),
});

export const projectPlanSchema = z.object({
  phases: z.array(apiPhaseSchema),
  tasks: z.array(apiTaskSchema),
  dependencies: z.array(apiDependencySchema),
});

export type ApiPhase = z.infer<typeof apiPhaseSchema>;
export type ApiTask = z.infer<typeof apiTaskSchema>;
export type ApiDependency = z.infer<typeof apiDependencySchema>;
export type Milestone = z.infer<typeof milestoneSchema>;
export type ProjectPlan = z.infer<typeof projectPlanSchema>;

export async function getProjectPlan(projectId: string, signal?: AbortSignal) {
  return authedRequest(`/api/projects/${encodeURIComponent(projectId)}/plan`, projectPlanSchema, {
    signal,
  });
}

export async function createPhase(
  projectId: string,
  input: {
    name: string;
    description?: string | null;
    startDate?: string | null;
    dueDate?: string | null;
  },
) {
  return authedRequest(`/api/projects/${encodeURIComponent(projectId)}/phases`, apiPhaseSchema, {
    method: "POST",
    body: input,
  });
}

export async function updatePhase(
  projectId: string,
  phaseId: string,
  input: {
    name?: string;
    description?: string | null;
    startDate?: string | null;
    dueDate?: string | null;
    isOnHold?: boolean;
  },
) {
  return authedRequest(
    `/api/projects/${encodeURIComponent(projectId)}/phases/${encodeURIComponent(phaseId)}`,
    apiPhaseSchema,
    { method: "PATCH", body: input },
  );
}

export async function deletePhase(projectId: string, phaseId: string) {
  return authedVoidRequest(
    `/api/projects/${encodeURIComponent(projectId)}/phases/${encodeURIComponent(phaseId)}`,
    { method: "DELETE" },
  );
}

export async function createTask(
  projectId: string,
  input: {
    title: string;
    description?: string | null;
    phaseId?: string | null;
    priority?: Priority;
    status?: TaskStatus;
    startDate?: string | null;
    dueDate?: string | null;
    estimatedMinutes?: number | null;
    assigneeId?: string | null;
  },
) {
  return authedRequest(`/api/projects/${encodeURIComponent(projectId)}/tasks`, apiTaskSchema, {
    method: "POST",
    body: input,
  });
}

export async function updateTask(
  projectId: string,
  taskId: string,
  input: {
    title?: string;
    description?: string | null;
    phaseId?: string | null;
    priority?: Priority;
    status?: TaskStatus;
    startDate?: string | null;
    dueDate?: string | null;
    estimatedMinutes?: number | null;
    assigneeId?: string | null;
    position?: number;
  },
) {
  return authedRequest(
    `/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`,
    apiTaskSchema,
    { method: "PATCH", body: input },
  );
}

export async function reorderPhases(projectId: string, phaseIds: string[]) {
  return authedRequest(
    `/api/projects/${encodeURIComponent(projectId)}/phases/reorder`,
    z.array(apiPhaseSchema),
    { method: "PATCH", body: { phaseIds } },
  );
}

// Each group is the full ordered task list of one phase (phaseId null = Unassigned)
export interface TaskOrderGroup {
  phaseId: string | null;
  taskIds: string[];
}

export async function reorderTasks(projectId: string, groups: TaskOrderGroup[]) {
  return authedRequest(
    `/api/projects/${encodeURIComponent(projectId)}/tasks/reorder`,
    z.array(apiTaskSchema),
    { method: "PATCH", body: { groups } },
  );
}

export async function deleteTask(projectId: string, taskId: string) {
  return authedVoidRequest(
    `/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`,
    { method: "DELETE" },
  );
}

export async function addDependency(projectId: string, taskId: string, dependsOnTaskId: string) {
  return authedRequest(
    `/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/dependencies`,
    apiDependencySchema,
    { method: "POST", body: { dependsOnTaskId } },
  );
}

export async function removeDependency(projectId: string, taskId: string, dependsOnTaskId: string) {
  return authedVoidRequest(
    `/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/dependencies`,
    { method: "DELETE", body: { dependsOnTaskId } },
  );
}

export async function listMilestones(projectId: string, signal?: AbortSignal) {
  return authedRequest(
    `/api/projects/${encodeURIComponent(projectId)}/milestones`,
    z.array(milestoneSchema),
    { signal },
  );
}

export async function createMilestone(
  projectId: string,
  input: { title: string; description: string | null; dueDate: string },
) {
  return authedRequest(
    `/api/projects/${encodeURIComponent(projectId)}/milestones`,
    milestoneSchema,
    { method: "POST", body: input },
  );
}

export async function updateMilestone(
  projectId: string,
  milestoneId: string,
  input: {
    title?: string;
    description?: string | null;
    dueDate?: string;
    status?: MilestoneStatus;
  },
) {
  return authedRequest(
    `/api/projects/${encodeURIComponent(projectId)}/milestones/${encodeURIComponent(milestoneId)}`,
    milestoneSchema,
    { method: "PATCH", body: input },
  );
}

export async function deleteMilestone(projectId: string, milestoneId: string) {
  return authedRequest(
    `/api/projects/${encodeURIComponent(projectId)}/milestones/${encodeURIComponent(milestoneId)}`,
    z.object({ id: z.string() }),
    { method: "DELETE" },
  );
}

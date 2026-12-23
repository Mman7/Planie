import { API_URL, reportSessionExpired } from "./auth";
import type {
  CreatePhasePayload,
  CreateTaskPayload,
  Phase,
  Project,
  Task,
  UpdatePhasePayload,
  UpdateTaskPayload,
} from "./planner-types";
import {
  Priority as ApiPriority,
  ProjectStatus as ApiProjectStatus,
  TaskStatus as ApiTaskStatus,
  PhaseStatus,
  calculatePhaseProgress,
  calculatePhaseStatus,
  calculateProjectProgress,
  type TaskDependency,
  type ProjectRole,
} from "@repo/shared";

export { ApiPriority, ApiProjectStatus, ApiTaskStatus, PhaseStatus };

enum ProjectDisplayStatus {
  InProgress = "In progress",
  OnTrack = "On track",
  AtRisk = "At risk",
  Archived = "Archived",
}

enum ProjectTone {
  Purple = "purple",
  Teal = "teal",
  Orange = "orange",
}

enum PhaseTone {
  Teal = "teal",
  Purple = "purple",
  Orange = "orange",
  Pink = "pink",
}

type ApiResponse<T> = { success: true; data: T; message?: string };

export type TransformationFailureCategory =
  | "REQUEST_INVALID"
  | "CONTEXT_INCOMPLETE"
  | "UNSUPPORTED_OPERATION"
  | "POLICY_VIOLATION"
  | "PROPOSAL_SCHEMA_INVALID"
  | "INTENT_COMPLIANCE_FAILED"
  | "DOMAIN_INVARIANT_FAILED"
  | "CONCURRENCY_CONFLICT"
  | "BACKEND_INTERNAL_ERROR";

export class ApiResponseError extends Error {
  public constructor(
    message: string,
    readonly code?: string,
    readonly category?: TransformationFailureCategory,
    readonly operation?: string,
    readonly targetId?: string,
    readonly recoverable?: boolean,
    readonly retryAttempted?: boolean,
    readonly suggestedAction?: string,
  ) {
    super(message);
    this.name = "ApiResponseError";
  }
}

export type ApiProject = {
  id: string;
  name: string;
  description: string | null;
  status: ApiProjectStatus;
  archivedFromStatus?: ApiProjectStatus | null;
  accessRole?: ProjectRole | null;
  priority: ApiPriority;
  color: string | null;
  startDate: string | null;
  dueDate: string | null;
  updatedAt: string | number | Date;
};

export type ApiPhase = {
  id: string;
  projectId: string;
  name: string;
  description: string | null;
  position: number;
  startDate: string | null;
  dueDate?: string | null;
  endDate: string | null;
  isOnHold?: boolean;
};

export type ApiTask = {
  id: string;
  projectId: string;
  phaseId: string | null;
  assigneeId: string | null;
  assigneeName?: string | null;
  title: string;
  description: string | null;
  status: ApiTaskStatus;
  priority: ApiPriority;
  startDate: string | null;
  dueDate: string | null;
  position: number;
  estimatedMinutes: number | null;
  completedAt: string | number | Date | null;
};

export type ApiDependency = {
  id: string;
  taskId: string;
  dependsOnTaskId: string;
  createdAt: string | number | Date;
};

export interface ProjectTransformationResponse {
  proposalId: string;
  recommendedPromptId?:
    "organize-phases" | "fill-gaps" | "break-down-tasks" | "improve-sequence" | null;
  summary: string;
  originalProject: {
    phases: { id: string; name: string }[];
    tasks: { id: string; title: string }[];
  };
  proposedProject: {
    project: {
      name: string;
      newMilestones?: { title: string; description: string | null; dueDate: string }[];
      phases: {
        id: string | null;
        ref?: string | null;
        name: string;
        description: string | null;
        startDate: string | null;
        dueDate: string | null;
        position?: number;
        isOnHold?: boolean;
      }[];
      tasks: {
        id: string | null;
        phaseId?: string | null;
        phaseRef?: string | null;
        title: string;
        description: string | null;
        status: string;
        priority: string;
        estimatedMinutes: number | null;
        startDate: string | null;
        dueDate: string | null;
        dependencies: string[];
      }[];
    };
  };
  changes: {
    added: { type: string; name?: string; title?: string }[];
    updated: { type: string; id: string; title: string; fields: string[] }[];
    removed: string[];
  };
  fieldChanges: {
    type: string;
    entityId: string | null;
    entityName: string;
    field: string;
    before: unknown;
    after: unknown;
  }[];
  orderingChanges: {
    entityType: "phase" | "task";
    entityId: string;
    entityTitle: string;
    fromPosition: number;
    toPosition: number;
    phaseName?: string;
  }[];
  dependencyChanges: {
    action: "ADDED" | "REMOVED";
    taskTitle: string;
    dependsOnTitle: string;
  }[];
  taskReplacements: {
    operation: "SPLIT_REPLACE";
    destructive: true;
    originalTaskId: string;
    originalTaskTitle: string;
    replacementTasks: { ref: string; title: string }[];
    dependencyMapping: {
      incoming: string[];
      outgoing: string[];
      firstReplacementRef: string;
      finalReplacementRef: string;
    };
  }[];
  debug?: {
    provider: string;
    model?: string;
    durationMs: number;
    generatedAt: string;
    responseStatus: string;
    stages: Record<string, unknown>;
  };
  expiresAt: string;
}

export type RecommendedPromptId = NonNullable<ProjectTransformationResponse["recommendedPromptId"]>;

export function generateProjectTransformation(
  projectId: string,
  instruction: string,
  recommendedPromptId?: RecommendedPromptId,
) {
  return request<ProjectTransformationResponse>(`/api/projects/${projectId}/ai/transform`, {
    method: "POST",
    body: JSON.stringify({ instruction, recommendedPromptId }),
  });
}

export function confirmProjectTransformation(
  projectId: string,
  proposalId: string,
  acknowledgeDeletions = false,
) {
  return request<unknown>(`/api/projects/${projectId}/ai/transform/confirm`, {
    method: "POST",
    body: JSON.stringify({ proposalId, acknowledgeDeletions }),
  });
}

export function rejectProjectTransformation(projectId: string, proposalId: string) {
  return request<{ rejected: boolean }>(`/api/projects/${projectId}/ai/transform/reject`, {
    method: "POST",
    body: JSON.stringify({ proposalId }),
  });
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body) headers.set("Content-Type", "application/json");
  const response = await fetchApi(path, init, headers);
  const payload = (await response.json().catch(() => null)) as ApiResponse<T> | {
    error?: {
      code?: string;
      category?: TransformationFailureCategory;
      message?: string;
      operation?: string;
      targetId?: string;
      recoverable?: boolean;
      retryAttempted?: boolean;
      suggestedAction?: string;
    };
    message?: string;
  } | null;
  if (!response.ok) throwApiResponseError(response, payload);
  if (response.status === 204) return undefined as T;
  return (payload as ApiResponse<T>).data;
}

async function fetchApi(
  path: string,
  init: RequestInit | undefined,
  headers: Headers,
): Promise<Response> {
  try {
    return await fetch(`${API_URL}${path}`, {
      ...init,
      credentials: "include",
      headers,
    });
  } catch (error) {
    throw new Error(`Unable to reach the API at ${API_URL}. ${getErrorMessage(error)}`);
  }
}

function throwApiResponseError(
  response: Response,
  payload: ApiResponse<unknown> | {
    error?: {
      code?: string;
      category?: TransformationFailureCategory;
      message?: string;
      operation?: string;
      targetId?: string;
      recoverable?: boolean;
      retryAttempted?: boolean;
      suggestedAction?: string;
    };
    message?: string;
  } | null,
): never {
  reportSessionExpired(response);
  const failure = payload && "error" in payload ? payload.error : undefined;
  throw new ApiResponseError(
    [failure?.message, failure?.suggestedAction].filter(Boolean).join(" ") || "Request failed",
    failure?.code,
    failure?.category,
    failure?.operation,
    failure?.targetId,
    failure?.recoverable,
    failure?.retryAttempted,
    failure?.suggestedAction,
  );
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Unknown network error";
}

interface ProjectPage {
  items: ApiProject[];
  total: number;
  page: number;
  limit: number;
}

export async function listProjects(signal?: AbortSignal) {
  const first = await request<ProjectPage>("/api/projects", { signal });
  const projects = new Map(first.items.map((project) => [project.id, project]));
  const lastPage = Math.ceil(first.total / first.limit);
  for (let page = first.page + 1; page <= lastPage; page++) {
    const next = await request<ProjectPage>(
      `/api/projects?page=${String(page)}&limit=${String(first.limit)}`,
      { signal },
    );
    for (const project of next.items) projects.set(project.id, project);
  }
  return { items: [...projects.values()] };
}

export function createProject(input: { name: string; description?: string; dueDate?: string }) {
  return request<ApiProject>("/api/projects", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateProject(
  projectId: string,
  input: {
    name?: string;
    description?: string;
    startDate?: string | null;
    dueDate?: string | null;
    status?: ApiProjectStatus;
  },
) {
  return request<ApiProject>(`/api/projects/${projectId}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deleteProject(projectId: string) {
  return request<undefined>(`/api/projects/${projectId}`, { method: "DELETE" });
}

export function getProjectPlan(projectId: string, signal?: AbortSignal) {
  return request<{ phases: ApiPhase[]; tasks: ApiTask[]; dependencies: ApiDependency[] }>(
    `/api/projects/${encodeURIComponent(projectId)}/plan`,
    { signal },
  );
}

export function createPhase(projectId: string, input: CreatePhasePayload) {
  return request<ApiPhase>(`/api/projects/${projectId}/phases`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updatePhase(projectId: string, phaseId: string, input: UpdatePhasePayload) {
  return request<ApiPhase>(`/api/projects/${projectId}/phases/${phaseId}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function reorderPhases(projectId: string, phaseIds: string[]) {
  return request<ApiPhase[]>(`/api/projects/${projectId}/phases/reorder`, {
    method: "PATCH",
    body: JSON.stringify({ phaseIds }),
  });
}

export function deletePhase(projectId: string, phaseId: string) {
  return request<undefined>(`/api/projects/${projectId}/phases/${phaseId}`, { method: "DELETE" });
}

export function createTask(projectId: string, input: CreateTaskPayload) {
  return request<ApiTask>(`/api/projects/${projectId}/tasks`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateTask(projectId: string, taskId: string, input: UpdateTaskPayload) {
  return request<ApiTask>(`/api/projects/${projectId}/tasks/${taskId}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deleteTask(projectId: string, taskId: string) {
  return request<undefined>(`/api/projects/${projectId}/tasks/${taskId}`, { method: "DELETE" });
}

export function addDependency(projectId: string, taskId: string, dependsOnTaskId: string) {
  return request<ApiDependency>(`/api/projects/${projectId}/tasks/${taskId}/dependencies`, {
    method: "POST",
    body: JSON.stringify({ dependsOnTaskId }),
  });
}

export function removeDependency(projectId: string, taskId: string, dependsOnTaskId: string) {
  return request<undefined>(`/api/projects/${projectId}/tasks/${taskId}/dependencies`, {
    method: "DELETE",
    body: JSON.stringify({ dependsOnTaskId }),
  });
}

export function toProject(
  project: ApiProject,
  phases: ApiPhase[] = [],
  tasks: ApiTask[] = [],
  dependencies: ApiDependency[] = [],
): Project {
  const tone = getProjectTone(project.color) as Project["tone"];
  const mappedTasks = tasks.map((task) => toTask(task, project.id));
  const sortedPhases = [...phases].sort((a, b) => a.position - b.position);
  const mappedPhases: Phase[] = sortedPhases.map((phase, index) => {
    const phaseTasks = mappedTasks.filter((task) => task.phaseId === phase.id);
    const domainPhase = {
      id: phase.id,
      projectId: project.id,
      startDate: phase.startDate,
      dueDate: phase.dueDate ?? phase.endDate,
      isOnHold: Boolean(phase.isOnHold),
    };
    return {
      id: phase.id,
      projectId: project.id,
      name: phase.name,
      description: phase.description ?? null,
      position: phase.position,
      startDate: phase.startDate,
      dueDate: phase.dueDate ?? phase.endDate,
      isOnHold: Boolean(phase.isOnHold),
      status: calculatePhaseStatus(domainPhase, mappedTasks),
      progress: calculatePhaseProgress(phase.id, mappedTasks),
      tone: [PhaseTone.Teal, PhaseTone.Purple, PhaseTone.Orange, PhaseTone.Pink][index % 4],
      tasks: phaseTasks,
    };
  });

  const unassignedTasks = mappedTasks.filter((task) => task.phaseId === null);
  const mappedDependencies: TaskDependency[] = dependencies.map((dep) => ({
    id: dep.id,
    taskId: dep.taskId,
    dependsOnTaskId: dep.dependsOnTaskId,
    createdAt: dep.createdAt ? new Date(dep.createdAt).toISOString() : new Date().toISOString(),
  }));

  return {
    id: project.id,
    name: project.name,
    description: project.description ?? "",
    startDate: project.startDate ?? undefined,
    dueDate: project.dueDate ?? undefined,
    status: projectStatus(project.status),
    archived: project.status === ApiProjectStatus.Archived,
    archivedFromStatus: project.archivedFromStatus,
    accessRole: project.accessRole,
    progress: calculateProjectProgress(mappedTasks),
    tone,
    edited: formatEdited(project.updatedAt),
    phases: mappedPhases,
    unassignedTasks,
    dependencies: mappedDependencies,
  };
}

function toTaskSchedule(task: ApiTask) {
  return {
    startDate: task.startDate ?? null,
    dueDate: task.dueDate ?? null,
    estimatedMinutes: task.estimatedMinutes ?? null,
    completedAt: task.completedAt ? new Date(task.completedAt).toISOString() : null,
    due: task.dueDate ?? "",
    start: 0,
    span: Math.max(6, Math.round((task.estimatedMinutes ?? 60) / 60)),
  };
}

export function toTask(task: ApiTask, projectId?: string): Task {
  return {
    id: task.id,
    projectId: task.projectId || (projectId ?? ""),
    phaseId: task.phaseId ?? null,
    name: task.title,
    assigneeId: task.assigneeId ?? null,
    description: task.description ?? null,
    status: task.status,
    priority: task.priority,
    assignee: task.assigneeName ?? "",
    position: task.position,
    progress: getTaskProgress(task.status),
    ...toTaskSchedule(task),
  };
}

export function recomputeProjectDerivedState(project: Project): Project {
  const allTasks = [...project.phases.flatMap((phase) => phase.tasks), ...project.unassignedTasks];
  const updatedPhases = project.phases.map((phase) => ({
    ...phase,
    status: calculatePhaseStatus(phase, allTasks),
    progress: calculatePhaseProgress(phase.id, allTasks),
  }));
  return {
    ...project,
    phases: updatedPhases,
    progress: calculateProjectProgress(allTasks),
  };
}

function getProjectTone(color: string | null): ProjectTone {
  const normalizedColor = color as unknown as ProjectTone | null;
  if (normalizedColor === ProjectTone.Teal) return ProjectTone.Teal;
  if (normalizedColor === ProjectTone.Orange) return ProjectTone.Orange;
  return ProjectTone.Purple;
}

function getTaskProgress(status: ApiTaskStatus) {
  if (status === ApiTaskStatus.Completed) return 100;
  if (status === ApiTaskStatus.InReview) return 75;
  if (status === ApiTaskStatus.InProgress) return 50;
  return 0;
}

function projectStatus(status: ApiProjectStatus): Project["status"] {
  if (status === ApiProjectStatus.Archived) return ProjectDisplayStatus.Archived;
  if (status === ApiProjectStatus.Completed) return ProjectDisplayStatus.OnTrack;
  if (status === ApiProjectStatus.OnHold) return ProjectDisplayStatus.AtRisk;
  return ProjectDisplayStatus.InProgress;
}

function formatEdited(value: ApiProject["updatedAt"]) {
  return value ? `Updated ${new Date(value).toLocaleDateString()}` : "Recently updated";
}

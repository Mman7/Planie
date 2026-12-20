import { Priority, ProjectStatus, TaskStatus } from "@repo/shared";
import { z } from "zod";
import { ProjectRole } from "@/constants/enums";
import { authedRequest, authedVoidRequest } from "@/lib/api/authed";

export const projectSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  status: z.enum(ProjectStatus),
  archivedFromStatus: z.enum(ProjectStatus).nullable().optional(),
  accessRole: z.enum(ProjectRole).nullable().optional(),
  startDate: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  updatedAt: z.union([z.string(), z.number()]).optional(),
});

const pageSchema = z.object({
  items: z.array(projectSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
});

const transformationSchema = z.object({
  proposalId: z.string(),
  recommendedPromptId: z
    .enum(["organize-phases", "fill-gaps", "break-down-tasks", "improve-sequence"])
    .nullable()
    .optional(),
  summary: z.string().optional().default(""),
  originalProject: z.object({
    phases: z.array(z.object({ id: z.string(), name: z.string() })),
    tasks: z.array(z.object({ id: z.string(), title: z.string() })),
  }),
  proposedProject: z.object({
    project: z.object({
      name: z.string(),
      newMilestones: z
        .array(
          z.object({
            title: z.string(),
            description: z.string().nullable(),
            dueDate: z.string(),
          }),
        )
        .optional(),
      phases: z.array(
        z.object({
          id: z.string().nullable(),
          ref: z.string().nullable().optional(),
          name: z.string(),
          description: z.string().nullable(),
          startDate: z.string().nullable(),
          dueDate: z.string().nullable(),
          position: z.number().int().optional(),
          isOnHold: z.boolean().optional(),
        }),
      ),
      tasks: z.array(
        z.object({
          id: z.string().nullable(),
          phaseId: z.string().nullable().optional(),
          phaseRef: z.string().nullable().optional(),
          title: z.string(),
          description: z.string().nullable(),
          status: z.enum(TaskStatus),
          priority: z.enum(Priority),
          estimatedMinutes: z.number().int().nullable(),
          startDate: z.string().nullable(),
          dueDate: z.string().nullable(),
          dependencies: z.array(z.string()),
        }),
      ),
    }),
  }),
  changes: z.object({
    added: z.array(
      z.object({ type: z.string(), name: z.string().optional(), title: z.string().optional() }),
    ),
    updated: z.array(
      z.object({
        type: z.string(),
        id: z.string(),
        title: z.string(),
        fields: z.array(z.string()),
      }),
    ),
    removed: z.array(z.string()),
  }),
  fieldChanges: z.array(
    z.object({
      type: z.string(),
      entityId: z.string().nullable(),
      entityName: z.string(),
      field: z.string(),
      before: z.unknown().optional(),
      after: z.unknown().optional(),
    }),
  ),
  orderingChanges: z
    .array(
      z.object({
        entityType: z.enum(["phase", "task"]),
        entityId: z.string(),
        entityTitle: z.string(),
        fromPosition: z.number(),
        toPosition: z.number(),
        phaseName: z.string().optional(),
      }),
    )
    .optional()
    .default([]),
  dependencyChanges: z
    .array(
      z.object({
        action: z.enum(["ADDED", "REMOVED"]),
        taskTitle: z.string(),
        dependsOnTitle: z.string(),
      }),
    )
    .optional()
    .default([]),
  taskReplacements: z
    .array(
      z.object({
        operation: z.literal("SPLIT_REPLACE"),
        destructive: z.literal(true),
        originalTaskId: z.string(),
        originalTaskTitle: z.string(),
        replacementTasks: z.array(z.object({ ref: z.string(), title: z.string() })),
        dependencyMapping: z.object({
          incoming: z.array(z.string()),
          outgoing: z.array(z.string()),
          firstReplacementRef: z.string(),
          finalReplacementRef: z.string(),
        }),
      }),
    )
    .optional()
    .default([]),
  expiresAt: z.string(),
});

export type ProjectRecord = z.infer<typeof projectSchema>;
export type ProjectTransformation = z.infer<typeof transformationSchema>;

export function isProjectId(value: string | undefined): value is string {
  return value !== undefined && /^[a-zA-Z0-9_-]+$/.test(value);
}

export async function listProjects(page: number, signal?: AbortSignal) {
  return authedRequest(`/api/projects?page=${String(page)}`, pageSchema, { signal });
}

export async function getProject(id: string, signal?: AbortSignal) {
  return authedRequest(`/api/projects/${encodeURIComponent(id)}`, projectSchema, { signal });
}

export async function createProject(input: {
  name: string;
  description?: string;
  dueDate?: string;
}) {
  return authedRequest("/api/projects", projectSchema, {
    method: "POST",
    body: input,
  });
}

export async function updateProject(
  projectId: string,
  input: {
    name?: string;
    description?: string;
    startDate?: string | null;
    dueDate?: string | null;
    status?: ProjectStatus;
  },
) {
  return authedRequest(`/api/projects/${encodeURIComponent(projectId)}`, projectSchema, {
    method: "PATCH",
    body: input,
  });
}

export async function deleteProject(projectId: string) {
  return authedVoidRequest(`/api/projects/${encodeURIComponent(projectId)}`, {
    method: "DELETE",
  });
}

export async function generateProjectTransformation(projectId: string, instruction: string) {
  return authedRequest(
    `/api/projects/${encodeURIComponent(projectId)}/ai/transform`,
    transformationSchema,
    {
      method: "POST",
      body: { instruction },
      timeoutMs: 60_000,
    },
  );
}

export async function confirmProjectTransformation(
  projectId: string,
  proposalId: string,
  acknowledgeDeletions = false,
) {
  return authedRequest(
    `/api/projects/${encodeURIComponent(projectId)}/ai/transform/confirm`,
    z.unknown(),
    {
      method: "POST",
      body: { proposalId, acknowledgeDeletions },
    },
  );
}

export async function rejectProjectTransformation(projectId: string, proposalId: string) {
  return authedRequest(
    `/api/projects/${encodeURIComponent(projectId)}/ai/transform/reject`,
    z.object({ rejected: z.boolean() }),
    {
      method: "POST",
      body: { proposalId },
    },
  );
}

export async function acceptInvitation(token: string) {
  return authedRequest(
    `/api/invitations/${encodeURIComponent(token)}/accept`,
    z.object({ projectId: z.string() }),
    { method: "POST" },
  );
}

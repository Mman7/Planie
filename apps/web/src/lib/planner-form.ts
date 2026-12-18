import { z } from "zod";
import { Priority, TaskStatus, validateDateRange, validatePhaseDateRange } from "@repo/shared";
import type { CreatePhasePayload, CreateTaskPayload, UpdateTaskPayload } from "./planner-types";

export const NO_PHASE_VALUE = "__none__";
export const UNASSIGNED_USER = "__unassigned__";

const taskFormFieldsSchema = z.object({
  projectId: z.string().min(1, "Project is required."),
  title: z.string().trim().min(1, "Title is required.").max(300),
  description: z.string(),
  phaseId: z.string(),
  priority: z.enum(Priority),
  status: z.enum(TaskStatus),
  assigneeId: z.string(),
  startDate: z.string(),
  dueDate: z.string(),
  estimatedMinutes: z.string().superRefine((value, ctx) => {
    if (!value.trim()) return;
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 100000) {
      ctx.addIssue({
        code: "custom",
        message: "Estimated minutes must be a whole number from 0 to 100000.",
      });
    }
  }),
  });

function refineTaskDateRange(
  values: Pick<CreateTaskFormValues, "startDate" | "dueDate">,
  ctx: z.RefinementCtx,
) {
  const result = validateDateRange(values.startDate || null, values.dueDate || null);
  if (!result.valid) {
    ctx.addIssue({
      code: "custom",
      path: ["dueDate"],
      message: result.error ?? "Invalid date range.",
    });
  }
}

export const createTaskFormSchema = taskFormFieldsSchema.superRefine(refineTaskDateRange);

export type CreateTaskFormValues = z.infer<typeof createTaskFormSchema>;

export const updateTaskFormSchema = taskFormFieldsSchema
  .omit({ projectId: true })
  .superRefine(refineTaskDateRange);
export type UpdateTaskFormValues = z.infer<typeof updateTaskFormSchema>;

export const phaseFormSchema = z
  .object({
    name: z.string().trim().min(1, "Phase name is required.").max(200),
    description: z.string().max(5000),
    startDate: z.string(),
    dueDate: z.string(),
  })
  .superRefine((values, ctx) => {
    const result = validatePhaseDateRange(values.startDate || null, values.dueDate || null);
    if (!result.valid) {
      ctx.addIssue({
        code: "custom",
        path: ["dueDate"],
        message: result.error ?? "Invalid phase date range.",
      });
    }
  });

export type PhaseFormValues = z.infer<typeof phaseFormSchema>;

export function buildCreateTaskPayload(values: CreateTaskFormValues): CreateTaskPayload {
  const parsed = values.estimatedMinutes.trim() ? Number(values.estimatedMinutes) : null;
  return {
    title: values.title.trim(),
    description: values.description.trim() || null,
    phaseId: values.phaseId === NO_PHASE_VALUE ? null : values.phaseId,
    priority: values.priority,
    status: values.status,
    assigneeId: values.assigneeId === UNASSIGNED_USER ? null : values.assigneeId,
    startDate: values.startDate || null,
    dueDate: values.dueDate || null,
    estimatedMinutes: parsed,
  };
}

export function buildUpdateTaskPayload(values: UpdateTaskFormValues): UpdateTaskPayload {
  const parsed = values.estimatedMinutes.trim() ? Number(values.estimatedMinutes) : null;
  return {
    title: values.title.trim(),
    description: values.description.trim() || null,
    phaseId: values.phaseId === NO_PHASE_VALUE ? null : values.phaseId,
    status: values.status,
    priority: values.priority,
    assigneeId: values.assigneeId === UNASSIGNED_USER ? null : values.assigneeId,
    startDate: values.startDate || null,
    dueDate: values.dueDate || null,
    estimatedMinutes: parsed,
  };
}

export function buildPhasePayload(values: PhaseFormValues): CreatePhasePayload {
  return {
    name: values.name.trim(),
    description: values.description.trim() || null,
    startDate: values.startDate || null,
    dueDate: values.dueDate || null,
  };
}

import { z } from "zod";
import { Priority, ProjectStatus, TaskStatus } from "@repo/shared";

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable();
const taskDateSchema = dateSchema;
const taskSchema = z.object({
  id: z.string().min(1).nullable(),
  ref: z.string().min(1).nullable(),
  phaseId: z.string().min(1).nullable(),
  phaseRef: z.string().min(1).nullable(),
  title: z.string().trim().min(1).max(300),
  description: z.string().max(10000).nullable(),
  status: z.enum(TaskStatus),
  priority: z.enum(Priority),
  estimatedMinutes: z.number().int().min(0).max(100000).nullable(),
  startDate: taskDateSchema,
  dueDate: taskDateSchema,
  dependencies: z.array(z.string().min(1)),
});
const phaseSchema = z.object({
  id: z.string().min(1).nullable(),
  ref: z.string().min(1).nullable(),
  name: z.string().trim().min(1).max(200),
  description: z.string().max(5000).nullable(),
  startDate: dateSchema,
  dueDate: dateSchema,
  position: z.number().int().min(0).optional(),
  isOnHold: z.boolean().optional(),
});

export const transformedProjectSchema = z.object({
  project: z.object({
    name: z.string().trim().min(1).max(200),
    description: z.string().max(10000).nullable(),
    status: z.enum(ProjectStatus).optional(),
    priority: z.enum(Priority).optional(),
    startDate: dateSchema.optional(),
    dueDate: dateSchema.optional(),
    color: z.string().max(32).nullable().optional(),
    icon: z.string().max(64).nullable().optional(),
    phases: z.array(phaseSchema).max(100),
    tasks: z.array(taskSchema).max(1000),
    newMilestones: z
      .array(
        z.object({
          title: z.string().trim().min(1).max(200),
          description: z.string().max(5000).nullable(),
          dueDate: z.iso.date(),
        }),
      )
      .max(25)
      .optional(),
  }),
});

const GEMINI_UNSUPPORTED_KEYS = new Set([
  "$schema",
  "additionalProperties",
  "pattern",
  "minLength",
  "maxLength",
  "minItems",
  "maxItems",
  "minimum",
  "maximum",
]);

function toGeminiSchemaNode(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(toGeminiSchemaNode);
  if (typeof value !== "object" || value === null) return value;
  const object = value as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(object)
      .filter(([key]) => !GEMINI_UNSUPPORTED_KEYS.has(key))
      .map(([key, child]) => [
        key,
        key === "type" && typeof child === "string"
          ? child.toUpperCase()
          : toGeminiSchemaNode(child),
      ]),
  );
}

export const transformedProjectGeminiSchema = toGeminiSchemaNode(
  z.toJSONSchema(transformedProjectSchema, { target: "openapi-3.0" }),
) as Record<string, unknown>;
export const transformRequestSchema = z
  .object({ instruction: z.string().trim().min(1).max(5000) })
  .strict();
export const confirmRequestSchema = z.object({ proposalId: z.uuid() }).strict();
export type TransformedProject = z.infer<typeof transformedProjectSchema>["project"];

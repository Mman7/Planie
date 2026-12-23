import { z } from "zod";
import { Priority, ProjectStatus, TaskStatus } from "@repo/shared";

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable();
const entityIdSchema = z.uuid().nullable();
const taskDateSchema = dateSchema;
const taskSchema = z.object({
  id: entityIdSchema,
  ref: z.string().min(1).nullable(),
  phaseId: entityIdSchema,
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
  id: entityIdSchema,
  ref: z.string().min(1).nullable(),
  name: z.string().trim().min(1).max(200),
  description: z.string().max(5000).nullable(),
  startDate: dateSchema,
  dueDate: dateSchema,
  position: z.number().int().min(0).optional(),
  isOnHold: z.boolean().optional(),
});

export const operationTypeSchema = z.enum([
  "ADD",
  "ADD_TASK",
  "ADD_PHASE",
  "UPDATE",
  "UPDATE_TASK",
  "UPDATE_PHASE",
  "UPDATE_DEPENDENCY",
  "REMOVE",
  "SPLIT",
  "SPLIT_PHASE",
  "SPLIT_TASK",
  "SPLIT_REPLACE",
  "MERGE",
  "MERGE_PHASE",
  "MERGE_TASK",
  "MOVE",
  "MOVE_TASK",
  "MOVE_PHASE",
  "REORDER",
  "REORDER_TASK",
  "REORDER_PHASE",
  "RESCHEDULE",
  "RESCHEDULE_TASK",
  "DUPLICATE",
  "DUPLICATE_TASK",
]);
export const entityTypeSchema = z.enum(["PROJECT", "PHASE", "TASK", "MILESTONE", "DEPENDENCY"]);

export const operationIntentSchema = z.object({
  operation: operationTypeSchema,
  target: z.object({
    entityType: entityTypeSchema,
    ids: z.array(z.string()),
  }),
  scope: z.enum(["TARGET_ONLY", "RELATED_ENTITIES", "PROJECT_WIDE"]),
  requestedChanges: z.array(z.string()),
  destructive: z.boolean(),
  explicitlyAuthorizedDeletions: z.array(z.string()),
  replacementMappings: z
    .array(
      z.object({
        originalTaskId: z.string().min(1),
        replacementTaskRefs: z.array(z.string().min(1)).min(2),
        dependencyMapping: z.object({
          incoming: z.array(z.string()),
          outgoing: z.array(z.string()),
          firstReplacementRef: z.string().min(1),
          finalReplacementRef: z.string().min(1),
        }),
      }),
    )
    .optional(),
});

export const transformationIntentSchema = z.object({
  operations: z.array(operationIntentSchema),
  requiresClarification: z.boolean(),
  clarificationReason: z.string().nullable().optional(),
});

export const transformedProjectSchema = z.object({
  summary: z.string().trim().min(1).max(1000),
  intent: transformationIntentSchema.optional(),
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
export const recommendedPromptIdSchema = z.enum([
  "organize-phases",
  "fill-gaps",
  "break-down-tasks",
  "improve-sequence",
]);
export type RecommendedPromptId = z.infer<typeof recommendedPromptIdSchema>;
export const transformRequestSchema = z.object({
  instruction: z.string(),
  recommendedPromptId: recommendedPromptIdSchema.optional(),
});
export const confirmRequestSchema = z
  .object({
    proposalId: z.string().trim().min(1),
    acknowledgeDeletions: z.boolean().default(false),
  })
  .strict();
export type TransformationIntent = z.infer<typeof transformationIntentSchema>;
export type OperationIntent = z.infer<typeof operationIntentSchema>;
export type OperationType = z.infer<typeof operationTypeSchema>;
export type TransformedProject = z.infer<typeof transformedProjectSchema>["project"];

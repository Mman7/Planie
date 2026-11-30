import { z } from "zod";
import { createPhaseSchema, createTaskSchema } from "../planning/planning.validation";

const id = z.string().min(1).max(128);
const taskFields = createTaskSchema.omit({ assigneeId: true, actualMinutes: true, position: true });
const phaseFields = createPhaseSchema.omit({ position: true, endDate: true });
const taskExtras = {
  dependencies: z.array(id).max(20).optional(),
  calculateDueDate: z.boolean().optional(),
};
const operation = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("create_task"), fields: taskFields.extend(taskExtras) }),
  z.strictObject({
    kind: z.literal("update_task"),
    id,
    fields: taskFields.partial().extend(taskExtras),
  }),
  z.strictObject({ kind: z.literal("delete_task"), id }),
  z.strictObject({ kind: z.literal("create_phase"), fields: phaseFields }),
  z.strictObject({ kind: z.literal("update_phase"), id, fields: phaseFields.partial() }),
]);

export const operationsSchema = z.strictObject({ operations: z.array(operation).min(1).max(12) });
export const workingTimeSchema = z.strictObject({
  workingDays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  startTime: z.iso.time({ precision: -1 }),
  endTime: z.iso.time({ precision: -1 }),
  breakEnabled: z.boolean(),
  breakStart: z.iso.time({ precision: -1 }).nullable(),
  breakEnd: z.iso.time({ precision: -1 }).nullable(),
});

export const decisionSchema = z.strictObject({
  decision: z.enum(["confirm", "reject"]),
  acknowledgeDeletion: z.boolean().default(false),
});

export const proposalSchema = z.object({
  projectId: id,
  revision: z.number().int().nonnegative(),
  expiresAt: z.number().int(),
  workingTime: workingTimeSchema.optional(),
  input: operationsSchema,
});

export type Operation = z.infer<typeof operation>;
export type ProposalInput = z.infer<typeof operationsSchema>;
export type WorkingTime = z.infer<typeof workingTimeSchema>;
export type Decision = z.infer<typeof decisionSchema>;

import { z } from "zod";

export const createMilestoneSchema = z.strictObject({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000).nullable().optional(),
  dueDate: z.iso.date(),
  status: z.enum(["PENDING", "COMPLETED"]).optional(),
});

export const updateMilestoneSchema = createMilestoneSchema.partial();
export type CreateMilestoneInput = z.infer<typeof createMilestoneSchema>;
export type UpdateMilestoneInput = z.infer<typeof updateMilestoneSchema>;

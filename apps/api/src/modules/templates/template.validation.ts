import { Priority } from "@repo/shared";
import { z } from "zod";

const name = z.string().trim().min(1).max(200);
export const templatePrioritySchema = z.enum(Priority);
export const saveTemplateSchema = z.strictObject({ projectId: z.string().min(1), name });
export const useTemplateSchema = z.strictObject({ name: name.optional() });

export const templatePlanSchema = z.object({
  description: z.string().nullable(),
  phases: z.array(z.object({ ref: z.string(), name, description: z.string().nullable() })),
  tasks: z.array(
    z.object({
      ref: z.string(),
      title: name,
      description: z.string().nullable(),
      phaseRef: z.string().nullable(),
      priority: templatePrioritySchema,
      estimatedMinutes: z.number().int().nullable(),
      dependencies: z.array(z.string()),
    }),
  ),
});

export type TemplatePlan = z.infer<typeof templatePlanSchema>;

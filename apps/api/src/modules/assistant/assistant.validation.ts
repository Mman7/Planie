import { z } from "zod";
import { workingTimeSchema } from "./assistant.actions.validation";

const title = z.string().trim().min(1).max(120);
const projectId = z.string().min(1).max(128).nullable();

export const createConversationSchema = z.strictObject({
  title: title.default("New conversation"),
  projectId: projectId.default(null),
});

export const updateConversationSchema = z
  .strictObject({
    title: title.optional(),
    projectId: projectId.optional(),
  })
  .refine((value) => Object.keys(value).length > 0);

export const sendMessageSchema = z.strictObject({
  requestId: z.uuid(),
  content: z.string().trim().min(1).max(6000),
  workingTime: workingTimeSchema.optional(),
  timezone: z.string().min(1).max(100).optional(),
});

export type CreateConversationInput = z.infer<typeof createConversationSchema>;
export type UpdateConversationInput = z.infer<typeof updateConversationSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export const turnOptionsSchema = sendMessageSchema.pick({ workingTime: true, timezone: true });

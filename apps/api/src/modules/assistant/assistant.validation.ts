import { z } from "zod";
import { workingTimeSchema } from "./assistant.actions.validation";

const title = z.string().trim().min(1).max(120);
const projectId = z.string().min(1).max(128).nullable();

export const createConversationSchema = z.strictObject({
  title: title.default("New conversation"),
  projectId: projectId.default(null),
});

export const conversationListSchema = z.object({
  q: z.string().trim().max(160).default(""),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  before: z
    .string()
    .regex(/^\d{1,15}:[a-zA-Z0-9_-]{1,128}$/)
    .transform((value) => {
      const separator = value.indexOf(":");
      return {
        updatedAt: new Date(Number(value.slice(0, separator))),
        id: value.slice(separator + 1),
      };
    })
    .optional(),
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
export type ConversationListInput = z.infer<typeof conversationListSchema>;
export type UpdateConversationInput = z.infer<typeof updateConversationSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export const turnOptionsSchema = sendMessageSchema.pick({ workingTime: true, timezone: true });

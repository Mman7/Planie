import { z } from "zod";
import { authedRequest, authedVoidRequest } from "@/lib/api/authed";

const conversationSchema = z.object({
  id: z.string(),
  projectId: z.string().nullable(),
  title: z.string(),
  updatedAt: z.string(),
  matchedInMessage: z.boolean().optional(),
});

const conversationPageSchema = z.object({
  items: z.array(conversationSchema),
  nextCursor: z.string().nullable(),
});

const messageSchema = z.object({
  id: z.string(),
  requestId: z.string(),
  role: z.enum(["USER", "ASSISTANT", "TOOL"]),
  messageType: z.enum(["TEXT", "ACTION_PROPOSAL", "TOOL_RESULT", "ERROR"]),
  content: z.string(),
  metadata: z.unknown(),
});

export type Conversation = z.infer<typeof conversationSchema>;
export type ChatMessage = z.infer<typeof messageSchema>;

export async function listConversations(query = "", signal?: AbortSignal) {
  const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
  return authedRequest(`/api/assistant/conversations${qs}`, conversationPageSchema, { signal });
}

export async function createConversation(input: { title?: string; projectId?: string | null }) {
  return authedRequest("/api/assistant/conversations", conversationSchema, {
    method: "POST",
    body: input,
  });
}

export async function deleteConversation(id: string) {
  return authedVoidRequest(`/api/assistant/conversations/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function listMessages(id: string, signal?: AbortSignal) {
  return authedRequest(
    `/api/assistant/conversations/${encodeURIComponent(id)}/messages`,
    z.array(messageSchema),
    { signal },
  );
}

export async function sendAssistantMessage(
  conversationId: string,
  input: { requestId: string; content: string; timezone?: string },
) {
  return authedRequest(
    `/api/assistant/conversations/${encodeURIComponent(conversationId)}/messages`,
    messageSchema,
    {
      method: "POST",
      body: input,
      timeoutMs: 60_000,
    },
  );
}

export async function decideProposal(
  conversationId: string,
  proposalId: string,
  decision: "confirm" | "reject",
  acknowledgeDeletion = false,
) {
  return authedRequest(
    `/api/assistant/conversations/${encodeURIComponent(conversationId)}/proposals/${encodeURIComponent(proposalId)}/decision`,
    messageSchema,
    {
      method: "POST",
      body: { decision, acknowledgeDeletion },
    },
  );
}

import { request } from "@/lib/api";
import { sendStreaming } from "./assistant-stream";
import type { WorkingTimeSettings } from "@/lib/settings";

export interface Conversation {
  id: string;
  projectId: string | null;
  title: string;
  updatedAt: string;
  matchedInMessage?: boolean;
}

interface ConversationPage {
  items: Conversation[];
  nextCursor: string | null;
}

export interface ToolCall {
  id: number;
  name: string;
  arguments: string;
  result: unknown;
}

export interface ChatMessage {
  id: string;
  requestId: string;
  role: "USER" | "ASSISTANT" | "TOOL";
  messageType: "TEXT" | "ACTION_PROPOSAL" | "TOOL_RESULT" | "ERROR";
  content: string;
  metadata: unknown;
  toolCalls?: ToolCall[];
}

export interface ChatInput {
  requestId: string;
  content: string;
  workingTime?: WorkingTimeSettings;
  timezone?: string;
}

type ConversationInput = Partial<Pick<Conversation, "title" | "projectId">>;
export type Decision = "confirm" | "reject";
const CONVERSATIONS = "/api/assistant/conversations";

function conversationPath(id: string) {
  return CONVERSATIONS + "/" + encodeURIComponent(id);
}

export const assistantApi = {
  list: (query: string, before: string | null, signal?: AbortSignal) => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (before) params.set("before", before);
    const search = params.size ? `?${params}` : "";
    return request<ConversationPage>(CONVERSATIONS + search, { signal });
  },
  get: (id: string) => request<Conversation>(conversationPath(id)),
  create: (input: ConversationInput) =>
    request<Conversation>(CONVERSATIONS, {
      method: "POST",
      body: JSON.stringify(input),
    }),
  update: (id: string, input: ConversationInput) =>
    request<Conversation>(conversationPath(id), {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  remove: (id: string) => request<undefined>(conversationPath(id), { method: "DELETE" }),
  messages: (id: string, before?: string) => {
    const paging = before ? "?before=" + encodeURIComponent(before) : "";
    return request<ChatMessage[]>(conversationPath(id) + "/messages" + paging);
  },
  send: (id: string, input: ChatInput, onProgress: (tool: string) => void) =>
    sendStreaming(conversationPath(id) + "/messages", input, onProgress),
  decide: (id: string, proposalId: string, decision: Decision, acknowledgeDeletion: boolean) =>
    request<ChatMessage>(
      conversationPath(id) + "/proposals/" + encodeURIComponent(proposalId) + "/decision",
      {
        method: "POST",
        body: JSON.stringify({ decision, acknowledgeDeletion }),
      },
    ),
};

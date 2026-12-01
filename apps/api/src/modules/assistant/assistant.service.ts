import { AI_REQUEST_TIMEOUT_MS, type AIProvider } from "../ai/types/ai.types";
import { ConflictError } from "../../lib/errors";
import type {
  AssistantMessage,
  AssistantRepository,
  ConversationKey,
} from "./assistant.repository";
import { assistantFailure, conversationNotFound, projectNotFound } from "./assistant.errors";
import { runAssistantTurn } from "./assistant.turn";
import { createProposalService } from "./assistant.proposals.service";
import { buildAssistantHistory } from "./assistant-history";
import type { ProjectLoader } from "./assistant.context";
import {
  turnOptionsSchema,
  type CreateConversationInput,
  type SendMessageInput,
  type UpdateConversationInput,
} from "./assistant.validation";

export { conversationView } from "./assistant.repository";

const DISPLAY_LIMIT = 50;
// Keep the lease beyond the provider deadline so the Worker can save its reply.
const LEASE_WRITE_GRACE_MS = 10_000;
const TURN_LEASE_MS = AI_REQUEST_TIMEOUT_MS + LEASE_WRITE_GRACE_MS;

function buildMessage(
  id: string,
  input: SendMessageInput,
  role: AssistantMessage["role"],
): AssistantMessage {
  return {
    id: crypto.randomUUID(),
    conversationId: id,
    requestId: input.requestId,
    role,
    messageType: "TEXT",
    content: input.content,
    metadata: null,
    createdAt: new Date(),
  };
}

function turnMetadata(projectId: string | null, input: SendMessageInput) {
  return {
    projectId,
    turnOptions: { workingTime: input.workingTime, timezone: input.timezone },
  };
}

interface ClaimedTurn {
  key: ConversationKey;
  claim: NonNullable<Awaited<ReturnType<AssistantRepository["claimTurn"]>>>;
  onProgress?: (tool: string) => Promise<void>;
}

async function generateTurn(
  repository: AssistantRepository,
  provider: AIProvider,
  loadProject: ProjectLoader,
  { key, claim: { lease, userMessage }, onProgress }: ClaimedTurn,
) {
  const input = { requestId: userMessage.requestId, content: userMessage.content };
  try {
    const record = lease.projectId ? await loadProject(key.userId, lease.projectId) : undefined;
    if (lease.projectId && !record) {
      throw projectNotFound();
    }
    const deadlineAt = lease.expiresAt - LEASE_WRITE_GRACE_MS;
    const context = await buildAssistantHistory(repository, provider, userMessage, {
      projectId: lease.projectId,
      deadlineAt,
    });
    const reply = await runAssistantTurn(provider, {
      ...context,
      record,
      content: userMessage.content,
      deadlineAt,
      ...turnOptionsSchema.parse(lease.options),
      onProgress,
      onTool: async (tool) => {
        if (!(await repository.recordTool(userMessage.id, lease.token, tool))) {
          throw new ConflictError("MESSAGE_PENDING", "This message is already being processed.");
        }
      },
    });
    return {
      message: {
        ...buildMessage(key.id, { ...input, content: reply.text }, "ASSISTANT"),
        messageType: reply.isProposal ? ("ACTION_PROPOSAL" as const) : ("TEXT" as const),
        metadata: { projectId: lease.projectId, ...reply.metadata },
      },
    };
  } catch (error) {
    const failure = assistantFailure(error);
    return {
      failure,
      message: {
        ...buildMessage(key.id, { ...input, content: failure.message }, "ASSISTANT"),
        messageType: "ERROR" as const,
        metadata: { projectId: lease.projectId, code: failure.code },
      },
    };
  }
}

export function createAssistantService(
  repository: AssistantRepository,
  provider: AIProvider,
  loadProject: ProjectLoader,
) {
  async function get(key: ConversationKey) {
    const conversation = await repository.get(key);
    if (!conversation) {
      throw conversationNotFound();
    }
    return conversation;
  }

  async function authorizeProject(userId: string, projectId?: string | null) {
    if (projectId && !(await repository.ownsProject(userId, projectId))) {
      throw projectNotFound();
    }
  }

  async function existingReply(key: ConversationKey, requestId: string) {
    const reply = await repository.findReply(key, requestId);
    if (reply) return reply;
    throw new ConflictError("MESSAGE_PENDING", "This message is already being processed.");
  }

  async function send(
    key: ConversationKey,
    input: SendMessageInput,
    onProgress?: (tool: string) => Promise<void>,
  ) {
    const conversation = await get(key);
    await authorizeProject(key.userId, conversation.projectId);
    const claim = await repository.claimTurn({
      message: {
        ...buildMessage(key.id, input, "USER"),
        metadata: turnMetadata(conversation.projectId, input),
      },
      leaseDurationMs: TURN_LEASE_MS,
    });
    if (!claim) return existingReply(key, input.requestId);
    const result = await generateTurn(repository, provider, loadProject, {
      key,
      claim,
      onProgress,
    });
    const reply = await repository.finishTurn(
      result.message,
      claim.userMessage.id,
      claim.lease.token,
    );
    if (!reply) return existingReply(key, input.requestId);
    if (result.failure) throw result.failure;
    await authorizeProject(key.userId, claim.lease.projectId);
    return reply;
  }

  return {
    list: repository.list,
    get,
    async create(userId: string, input: CreateConversationInput) {
      await authorizeProject(userId, input.projectId);
      const now = new Date();
      return repository.create({
        id: crypto.randomUUID(),
        userId,
        ...input,
        createdAt: now,
        updatedAt: now,
      });
    },
    async update(key: ConversationKey, input: UpdateConversationInput) {
      await get(key);
      await authorizeProject(key.userId, input.projectId);
      const conversation = await repository.update(key, input);
      if (!conversation) {
        throw conversationNotFound();
      }
      return conversation;
    },
    async remove(key: ConversationKey) {
      if (!(await repository.remove(key))) {
        throw conversationNotFound();
      }
    },
    async history(key: ConversationKey, beforeId?: string) {
      await get(key);
      const cursor = beforeId ? await repository.message(key, beforeId) : undefined;
      if (beforeId && !cursor) {
        return [];
      }
      const messages = await repository.history(key, DISPLAY_LIMIT, cursor);
      const toolCalls = await repository.toolCalls(
        messages.filter(({ role }) => role === "USER").map(({ id }) => id),
      );
      const byMessage = new Map<string, Omit<(typeof toolCalls)[number], "messageId">[]>();
      for (const { messageId, ...tool } of toolCalls) {
        const entries = byMessage.get(messageId) ?? [];
        entries.push(tool);
        byMessage.set(messageId, entries);
      }
      return messages.map((message) => {
        const entries = byMessage.get(message.id);
        return entries ? { ...message, toolCalls: entries } : message;
      });
    },
    send,
    decide: createProposalService(repository, loadProject),
  };
}

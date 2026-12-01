import { readJson } from "../../lib/request";
import type { Context } from "hono";
import { streamSSE } from "hono/streaming";
import type { AppEnv } from "../../config/env";
import { errorResponse, successResponse } from "../../lib/response";
import { requireUserId } from "../auth/auth.session";
import { assistantFromEnv } from "./assistant.factory";
import { requireInferenceBudget } from "../ai/ai-inference-limit";
import { assistantFailure } from "./assistant.errors";
import { decisionSchema } from "./assistant.actions.validation";
import { conversationView } from "./assistant.service";
import {
  conversationListSchema,
  createConversationSchema,
  sendMessageSchema,
  updateConversationSchema,
} from "./assistant.validation";

function service({ env }: Context<AppEnv>) {
  return assistantFromEnv(env);
}

async function key(c: Context<AppEnv>) {
  return { userId: await requireUserId(c), id: c.req.param("id") ?? "" };
}

export async function listConversations(c: Context<AppEnv>) {
  const userId = await requireUserId(c);
  const input = conversationListSchema.parse(c.req.query());
  return c.json(successResponse(await service(c).list(userId, input)));
}

export async function createConversation(c: Context<AppEnv>) {
  const userId = await requireUserId(c);
  const input = createConversationSchema.parse(await readJson(c));
  return c.json(successResponse(conversationView(await service(c).create(userId, input))), 201);
}

export async function getConversation(c: Context<AppEnv>) {
  return c.json(successResponse(conversationView(await service(c).get(await key(c)))));
}

export async function updateConversation(c: Context<AppEnv>) {
  const conversation = await key(c);
  const input = updateConversationSchema.parse(await readJson(c));
  return c.json(successResponse(conversationView(await service(c).update(conversation, input))));
}

export async function deleteConversation(c: Context<AppEnv>) {
  await service(c).remove(await key(c));
  return c.body(null, 204);
}

export async function listMessages(c: Context<AppEnv>) {
  const before = c.req.query("before");
  return c.json(successResponse(await service(c).history(await key(c), before)));
}

export async function decideProposal(c: Context<AppEnv>) {
  const conversation = await key(c);
  const decision = decisionSchema.parse(await readJson(c));
  const result = await service(c).decide(
    { ...conversation, proposalId: c.req.param("proposalId") ?? "" },
    decision,
  );
  return c.json(successResponse(result));
}

export async function sendMessage(c: Context<AppEnv>) {
  const conversation = await key(c);
  const input = sendMessageSchema.parse(await readJson(c));
  const assistant = assistantFromEnv(c.env, conversation.userId);
  await assistant.get(conversation);
  await requireInferenceBudget(c, conversation.userId);
  if (!c.req.header("Accept")?.includes("text/event-stream")) {
    return c.json(successResponse(await assistant.send(conversation, input)));
  }
  return streamSSE(c, async (stream) => {
    try {
      const result = await assistant.send(conversation, input, async (tool) => {
        await stream.writeSSE({ event: "progress", data: JSON.stringify({ tool }) });
      });
      await stream.writeSSE({ event: "complete", data: JSON.stringify(result) });
    } catch (error) {
      const failure = assistantFailure(error);
      await stream.writeSSE({
        event: "failure",
        data: JSON.stringify(errorResponse(failure.code, failure.message)),
      });
    }
  });
}

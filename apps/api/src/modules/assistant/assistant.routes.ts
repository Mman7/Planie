import { Hono } from "hono";
import type { AppEnv } from "../../config/env";
import {
  createConversation,
  decideProposal,
  deleteConversation,
  getConversation,
  listConversations,
  listMessages,
  sendMessage,
  updateConversation,
} from "./assistant.controller";

export const assistantRoutes = new Hono<AppEnv>();
assistantRoutes.get("/conversations", listConversations);
assistantRoutes.post("/conversations", createConversation);
const CONVERSATION = "/conversations/:id";
assistantRoutes.get(CONVERSATION, getConversation);
assistantRoutes.patch(CONVERSATION, updateConversation);
assistantRoutes.delete(CONVERSATION, deleteConversation);
assistantRoutes.get("/conversations/:id/messages", listMessages);
assistantRoutes.post("/conversations/:id/messages", sendMessage);
assistantRoutes.post("/conversations/:id/proposals/:proposalId/decision", decideProposal);

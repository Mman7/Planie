import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { user } from "./auth.schema";
import { projects } from "./project.schema";

export const assistantConversations = sqliteTable(
  "assistant_conversations",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    projectId: text("project_id").references(() => projects.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    titleProjectScope: text("title_project_scope"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("assistant_conversations_user_updated_idx").on(table.userId, table.updatedAt),
    index("assistant_conversations_project_idx").on(table.projectId),
  ],
);

export const assistantMessages = sqliteTable(
  "assistant_messages",
  {
    id: text("id").primaryKey(),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => assistantConversations.id, { onDelete: "cascade" }),
    requestId: text("request_id").notNull(),
    role: text("role", { enum: ["USER", "ASSISTANT", "TOOL"] }).notNull(),
    messageType: text("message_type", {
      enum: ["TEXT", "ACTION_PROPOSAL", "TOOL_RESULT", "ERROR"],
    }).notNull(),
    content: text("content").notNull(),
    metadata: text("metadata", { mode: "json" }).$type<unknown>(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("assistant_messages_history_idx").on(table.conversationId, table.createdAt, table.id),
    uniqueIndex("assistant_messages_request_role_idx").on(
      table.conversationId,
      table.requestId,
      table.role,
    ),
  ],
);

export const assistantTurnLeases = sqliteTable("assistant_turn_leases", {
  messageId: text("message_id")
    .primaryKey()
    .references(() => assistantMessages.id, { onDelete: "cascade" }),
  token: text("token").notNull(),
  expiresAt: integer("expires_at").notNull(),
  projectId: text("project_id"),
  options: text("options", { mode: "json" }).$type<unknown>().notNull(),
});

export const assistantConversationSummaries = sqliteTable(
  "assistant_conversation_summaries",
  {
    conversationId: text("conversation_id")
      .notNull()
      .references(() => assistantConversations.id, { onDelete: "cascade" }),
    projectScope: text("project_scope").notNull(),
    throughId: text("through_id").notNull(),
    throughAt: integer("through_at", { mode: "timestamp_ms" }).notNull(),
    content: text("content").notNull(),
  },
  (table) => [primaryKey({ columns: [table.conversationId, table.projectScope] })],
);

export const assistantToolCalls = sqliteTable(
  "assistant_tool_calls",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    messageId: text("message_id")
      .notNull()
      .references(() => assistantMessages.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    arguments: text("arguments").notNull(),
    result: text("result", { mode: "json" }).$type<unknown>().notNull(),
  },
  (table) => [index("assistant_tool_calls_message_idx").on(table.messageId, table.id)],
);

import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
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

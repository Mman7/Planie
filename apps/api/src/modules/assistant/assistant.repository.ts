import { and, desc, eq, lt, or } from "drizzle-orm";
import { assistantConversations, assistantMessages, projects, type Database } from "@repo/database";
import { projectDeltaStatements } from "../planning/project-delta.repository";
import { canAccessProject } from "../projects/project-access.repository";
import type { ProjectDelta } from "../planning/project-planning.types";
import type { UpdateConversationInput } from "./assistant.validation";
import { createAssistantTurnRepository } from "./assistant-turn.repository";

export interface ConversationKey {
  userId: string;
  id: string;
}

export type AssistantMessage = typeof assistantMessages.$inferSelect;
type NewConversation = typeof assistantConversations.$inferInsert;

function owned({ userId, id }: ConversationKey) {
  return and(eq(assistantConversations.id, id), eq(assistantConversations.userId, userId));
}

export function createAssistantRepository(db: Database) {
  return {
    ...createAssistantTurnRepository(db),
    async ownsProject(userId: string, id: string) {
      const [project] = await db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.id, id), canAccessProject(db, userId)));
      return Boolean(project);
    },
    async create(input: NewConversation) {
      const [conversation] = await db.insert(assistantConversations).values(input).returning();
      return conversation;
    },
    list(userId: string) {
      return db
        .select()
        .from(assistantConversations)
        .where(eq(assistantConversations.userId, userId))
        .orderBy(desc(assistantConversations.updatedAt), desc(assistantConversations.id));
    },
    async get(key: ConversationKey) {
      const [conversation] = await db.select().from(assistantConversations).where(owned(key));
      return conversation;
    },
    async update(key: ConversationKey, input: UpdateConversationInput) {
      const [conversation] = await db
        .update(assistantConversations)
        .set({ ...input, updatedAt: new Date() })
        .where(owned(key))
        .returning();
      return conversation;
    },
    async remove(key: ConversationKey) {
      const [removed] = await db
        .delete(assistantConversations)
        .where(owned(key))
        .returning({ id: assistantConversations.id });
      return Boolean(removed);
    },
    history(key: ConversationKey, limit: number, before?: AssistantMessage, strictBefore = false) {
      const cursor =
        before &&
        (strictBefore
          ? lt(assistantMessages.createdAt, before.createdAt)
          : or(
              lt(assistantMessages.createdAt, before.createdAt),
              and(
                eq(assistantMessages.createdAt, before.createdAt),
                lt(assistantMessages.id, before.id),
              ),
            ));
      return db
        .select({ message: assistantMessages })
        .from(assistantMessages)
        .innerJoin(
          assistantConversations,
          eq(assistantMessages.conversationId, assistantConversations.id),
        )
        .where(and(owned(key), cursor))
        .orderBy(desc(assistantMessages.createdAt), desc(assistantMessages.id))
        .limit(limit)
        .then((rows) => rows.reverse().map((row) => row.message));
    },
    async message(key: ConversationKey, id: string) {
      const [row] = await db
        .select({ message: assistantMessages })
        .from(assistantMessages)
        .innerJoin(
          assistantConversations,
          eq(assistantMessages.conversationId, assistantConversations.id),
        )
        .where(and(owned(key), eq(assistantMessages.id, id)));
      return row?.message;
    },
    async decide(receipt: AssistantMessage, delta?: ProjectDelta) {
      // The receipt insert triggers project and expiry checks before any delta writes run.
      await db.batch([
        db.insert(assistantMessages).values(receipt),
        ...(delta ? projectDeltaStatements(db, delta) : []),
        db
          .update(assistantConversations)
          .set({ updatedAt: receipt.createdAt })
          .where(eq(assistantConversations.id, receipt.conversationId)),
      ]);
    },
    async findReply(conversationId: string, requestId: string) {
      const [message] = await db
        .select()
        .from(assistantMessages)
        .where(
          and(
            eq(assistantMessages.conversationId, conversationId),
            eq(assistantMessages.requestId, requestId),
            eq(assistantMessages.role, "ASSISTANT"),
          ),
        );
      return message;
    },
  };
}

export type AssistantRepository = ReturnType<typeof createAssistantRepository>;

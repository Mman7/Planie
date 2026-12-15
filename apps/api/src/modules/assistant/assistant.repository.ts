import { and, desc, eq, exists, getTableColumns, lt, or, sql, type SQLWrapper } from "drizzle-orm";
import { assistantConversations, assistantMessages, projects, type Database } from "@repo/database";
import { projectDeltaStatements } from "../planning/project-delta.repository";
import { canAccessProject } from "../projects/project-access.repository";
import type { ProjectDelta } from "../planning/project-planning.types";
import type { ConversationListInput, UpdateConversationInput } from "./assistant.validation";
import { createAssistantTurnRepository } from "./assistant-turn.repository";
import { createAssistantHistoryRepository } from "./assistant-history.repository";

export interface ConversationKey {
  userId: string;
  id: string;
}

export type AssistantMessage = typeof assistantMessages.$inferSelect;
export type AssistantConversation = typeof assistantConversations.$inferSelect;
type NewConversation = Omit<typeof assistantConversations.$inferInsert, "titleProjectScope"> & {
  projectId: string | null;
};

export function conversationView({
  id,
  projectId,
  title,
  createdAt,
  updatedAt,
  canReadCurrentProject,
}: AssistantConversation & { canReadCurrentProject: boolean }) {
  return { id, projectId: canReadCurrentProject ? projectId : null, title, createdAt, updatedAt };
}

function owned({ userId, id }: ConversationKey) {
  return and(eq(assistantConversations.id, id), eq(assistantConversations.userId, userId));
}

function hasProjectAccess(db: Database, userId: string, projectId: SQLWrapper) {
  return exists(
    db
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.id, projectId), canAccessProject(db, userId))),
  );
}

function visibleMessage(db: Database, userId: string) {
  const scope = sql<string>`json_extract(${assistantMessages.metadata}, '$.projectId')`;
  return or(
    sql`json_type(${assistantMessages.metadata}, '$.projectId') = 'null'`,
    hasProjectAccess(db, userId, scope),
  );
}

function conversationColumns(db: Database, userId: string) {
  const { title, titleProjectScope, projectId } = assistantConversations;
  return {
    ...getTableColumns(assistantConversations),
    title: sql<string>`CASE WHEN ${titleProjectScope} = '' OR ${hasProjectAccess(db, userId, titleProjectScope)}
      THEN ${title} ELSE 'Restricted conversation' END`,
    canReadCurrentProject: sql<boolean>`${hasProjectAccess(db, userId, projectId)}`.mapWith(
      Boolean,
    ),
  };
}

async function listConversations(
  db: Database,
  userId: string,
  { q, before, limit }: ConversationListInput,
) {
  const columns = conversationColumns(db, userId);
  const titleMatch = sql<number>`instr(lower(${columns.title}), lower(${q}))`;
  const messageMatch = exists(
    db
      .select({ id: assistantMessages.id })
      .from(assistantMessages)
      .where(
        and(
          eq(assistantMessages.conversationId, assistantConversations.id),
          visibleMessage(db, userId),
          sql`instr(lower(${assistantMessages.content}), lower(${q})) > 0`,
        ),
      ),
  );
  const rows = await db
    .select({ conversation: columns, titleMatch })
    .from(assistantConversations)
    .where(
      and(
        eq(assistantConversations.userId, userId),
        q ? or(sql`${titleMatch} > 0`, messageMatch) : undefined,
        before
          ? sql`(${assistantConversations.updatedAt}, ${assistantConversations.id})
        < (${before.updatedAt.getTime()}, ${before.id})`
          : undefined,
      ),
    )
    .orderBy(desc(assistantConversations.updatedAt), desc(assistantConversations.id))
    .limit(limit + 1);
  const items = rows.slice(0, limit).map(({ conversation, titleMatch: position }) => ({
    ...conversationView(conversation),
    matchedInMessage: Boolean(q) && position === 0,
  }));
  const last = items.at(-1);
  return {
    items,
    nextCursor:
      last && rows.length > limit ? `${String(last.updatedAt.getTime())}:${last.id}` : null,
  };
}

export function createAssistantRepository(db: Database) {
  async function get(key: ConversationKey) {
    const [conversation] = await db
      .select(conversationColumns(db, key.userId))
      .from(assistantConversations)
      .where(owned(key));
    return conversation;
  }

  return {
    ...createAssistantTurnRepository(db),
    ...createAssistantHistoryRepository(db),
    async ownsProject(userId: string, id: string) {
      const [project] = await db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.id, id), canAccessProject(db, userId)));
      return Boolean(project);
    },
    async create(input: NewConversation) {
      await db.insert(assistantConversations).values({
        ...input,
        titleProjectScope: input.projectId ?? "",
      });
      const conversation = await get({ id: input.id, userId: input.userId });
      if (!conversation) throw new Error("Could not create an Assistant conversation.");
      return conversation;
    },
    list: (userId: string, input: ConversationListInput) => listConversations(db, userId, input),
    get,
    async update(key: ConversationKey, input: UpdateConversationInput) {
      const [conversation] = await db
        .update(assistantConversations)
        .set({
          ...input,
          titleProjectScope:
            input.title === undefined
              ? undefined
              : sql`coalesce(${input.projectId === undefined ? assistantConversations.projectId : input.projectId}, '')`,
          updatedAt: new Date(),
        })
        .where(owned(key))
        .returning({ id: assistantConversations.id });
      return conversation ? get(key) : undefined;
    },
    async remove(key: ConversationKey) {
      const [removed] = await db
        .delete(assistantConversations)
        .where(owned(key))
        .returning({ id: assistantConversations.id });
      return Boolean(removed);
    },
    history(key: ConversationKey, limit: number, before?: AssistantMessage) {
      const cursor =
        before &&
        or(
          lt(assistantMessages.createdAt, before.createdAt),
          and(
            eq(assistantMessages.createdAt, before.createdAt),
            lt(assistantMessages.id, before.id),
          ),
        );
      return db
        .select({ message: assistantMessages })
        .from(assistantMessages)
        .innerJoin(
          assistantConversations,
          eq(assistantMessages.conversationId, assistantConversations.id),
        )
        .where(and(owned(key), visibleMessage(db, key.userId), cursor))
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
        .where(and(owned(key), visibleMessage(db, key.userId), eq(assistantMessages.id, id)));
      return row?.message;
    },
    async decide(receipt: AssistantMessage, delta?: ProjectDelta) {
      // The receipt insert triggers project and expiry checks before any delta writes run.
      const receiptInsert = db.insert(assistantMessages).values(receipt);
      const conversationUpdate = db
        .update(assistantConversations)
        .set({ updatedAt: receipt.createdAt })
        .where(eq(assistantConversations.id, receipt.conversationId));
      if (delta) {
        await db.batch([receiptInsert, ...projectDeltaStatements(db, delta), conversationUpdate]);
        return;
      }
      await db.batch([receiptInsert, conversationUpdate]);
    },
    async findReply(key: ConversationKey, requestId: string) {
      const [row] = await db
        .select({ message: assistantMessages })
        .from(assistantMessages)
        .innerJoin(
          assistantConversations,
          eq(assistantMessages.conversationId, assistantConversations.id),
        )
        .where(
          and(
            owned(key),
            visibleMessage(db, key.userId),
            eq(assistantMessages.requestId, requestId),
            eq(assistantMessages.role, "ASSISTANT"),
          ),
        );
      return row?.message;
    },
  };
}

export type AssistantRepository = ReturnType<typeof createAssistantRepository>;

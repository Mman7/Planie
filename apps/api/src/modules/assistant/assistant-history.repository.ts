import { and, asc, desc, eq, exists, inArray, lt, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import {
  assistantConversationSummaries as summaries,
  assistantMessages as messages,
  assistantToolCalls as tools,
  assistantTurnLeases as leases,
  type Database,
} from "@repo/database";

type MessagePosition = Pick<typeof messages.$inferSelect, "id" | "createdAt">;
type Summary = typeof summaries.$inferInsert;

export interface ToolExecution {
  name: string;
  arguments: string;
  result: unknown;
}

function position({ id, createdAt }: MessagePosition) {
  return sql`(${createdAt.getTime()}, ${id})`;
}

function projectHistory(conversationId: string, projectId: string | null) {
  return and(
    eq(messages.conversationId, conversationId),
    sql`json_type(${messages.metadata}, '$.projectId') IN ('text', 'null')
      AND json_extract(${messages.metadata}, '$.projectId') IS ${projectId}`,
    sql`${messages.messageType} <> 'ERROR'`,
  );
}

export function createAssistantHistoryRepository(db: Database) {
  return {
    async recentContext(
      conversationId: string,
      projectId: string | null,
      before: Date,
      limit: number,
    ) {
      const rows = await db
        .select()
        .from(messages)
        .where(and(projectHistory(conversationId, projectId), lt(messages.createdAt, before)))
        .orderBy(desc(messages.createdAt), desc(messages.id))
        .limit(limit);
      return rows.reverse();
    },
    olderContext(
      projectId: string | null,
      before: MessagePosition & { conversationId: string },
      limit: number,
      previous?: Summary,
    ) {
      const messagePosition = sql`(${messages.createdAt}, ${messages.id})`;
      return db
        .select()
        .from(messages)
        .where(
          and(
            projectHistory(before.conversationId, projectId),
            sql`${messagePosition} < ${position(before)}`,
            previous
              ? sql`${messagePosition} > ${position({ id: previous.throughId, createdAt: previous.throughAt })}`
              : undefined,
          ),
        )
        .orderBy(asc(messages.createdAt), asc(messages.id))
        .limit(limit);
    },
    async summary(conversationId: string, projectScope: string) {
      const [row] = await db
        .select()
        .from(summaries)
        .where(
          and(
            eq(summaries.conversationId, conversationId),
            eq(summaries.projectScope, projectScope),
          ),
        );
      return row;
    },
    saveSummary(summary: Summary) {
      return db
        .insert(summaries)
        .values(summary)
        .onConflictDoUpdate({
          target: [summaries.conversationId, summaries.projectScope],
          set: {
            content: summary.content,
            throughId: summary.throughId,
            throughAt: summary.throughAt,
          },
          setWhere: sql`(${summaries.throughAt}, ${summaries.throughId})
          < ${position({ id: summary.throughId, createdAt: summary.throughAt })}`,
        });
    },
    async recordTool(messageId: string, token: string, tool: ToolExecution) {
      const [row] = await db
        .insert(tools)
        .select(
          sql`
        SELECT NULL, ${messageId}, ${tool.name}, ${tool.arguments}, ${JSON.stringify(tool.result)}
        FROM ${leases} WHERE ${leases.messageId} = ${messageId} AND ${leases.token} = ${token}
      `,
        )
        .returning({ id: tools.id });
      return Boolean(row);
    },
    toolCalls(messageIds: string[]) {
      if (messageIds.length === 0) return Promise.resolve([]);
      return db
        .select()
        .from(tools)
        .where(inArray(tools.messageId, messageIds))
        .orderBy(asc(tools.id));
    },
    async contextToolCalls(messageIds: string[], before: Date, toolNames: string[]) {
      if (messageIds.length === 0) return [];
      const reply = alias(messages, "assistant_tool_reply");
      const completed = db
        .select({ id: reply.id })
        .from(reply)
        .where(
          and(
            eq(reply.conversationId, messages.conversationId),
            eq(reply.requestId, messages.requestId),
            eq(reply.role, "ASSISTANT"),
            lt(reply.createdAt, before),
          ),
        );
      const rows = await db
        .select({ tool: tools })
        .from(tools)
        .innerJoin(messages, eq(messages.id, tools.messageId))
        .where(
          and(
            inArray(tools.messageId, messageIds),
            inArray(tools.name, toolNames),
            exists(completed),
          ),
        )
        .orderBy(desc(tools.id))
        .limit(4);
      return rows.reverse().map(({ tool }) => tool);
    },
  };
}

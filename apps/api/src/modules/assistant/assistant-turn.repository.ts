import { and, eq, exists, sql } from "drizzle-orm";
import {
  assistantConversations,
  assistantMessages,
  assistantTurnLeases,
  type Database,
} from "@repo/database";

type Message = typeof assistantMessages.$inferSelect;

interface TurnClaim {
  message: Message;
  leaseDurationMs: number;
}

export function createAssistantTurnRepository(db: Database) {
  return {
    async claimTurn({ message, leaseDurationMs }: TurnClaim) {
      const token = crypto.randomUUID();
      const now = sql`unixepoch('subsec') * 1000`;
      const expiresAt = sql`${now} + ${leaseDurationMs}`;
      const userMessage = db
        .select()
        .from(assistantMessages)
        .where(
          and(
            eq(assistantMessages.conversationId, message.conversationId),
            eq(assistantMessages.requestId, message.requestId),
            eq(assistantMessages.role, "USER"),
          ),
        );
      // Claim from the saved message so retries retain the original project and options.
      const [, [lease], [savedMessage]] = await db.batch([
        db.insert(assistantMessages).values(message).onConflictDoNothing(),
        db
          .insert(assistantTurnLeases)
          .select(
            sql`
          SELECT original.id, ${token}, ${expiresAt},
            json_extract(original.metadata, '$.projectId'),
            COALESCE(json_extract(original.metadata, '$.turnOptions'), '{}')
          FROM (${userMessage}) AS original
          WHERE json_type(original.metadata, '$.projectId') IN ('text', 'null')
          AND NOT EXISTS (
            SELECT 1 FROM assistant_messages AS reply
            WHERE reply.conversation_id = original.conversation_id
              AND reply.request_id = original.request_id AND reply.role = 'ASSISTANT'
          )
        `,
          )
          .onConflictDoUpdate({
            target: assistantTurnLeases.messageId,
            set: { token, expiresAt },
            setWhere: sql`${assistantTurnLeases.expiresAt} <= ${now}`,
          })
          .returning(),
        userMessage,
        db
          .update(assistantConversations)
          .set({ updatedAt: new Date() })
          .where(
            and(
              eq(assistantConversations.id, message.conversationId),
              exists(
                db.select().from(assistantTurnLeases).where(eq(assistantTurnLeases.token, token)),
              ),
            ),
          ),
      ]);
      return lease && savedMessage ? { lease, userMessage: savedMessage } : undefined;
    },
    async finishTurn(message: Message, messageId: string, token: string) {
      // A worker that lost its lease cannot publish a late reply.
      const ownedLease = and(
        eq(assistantTurnLeases.messageId, messageId),
        eq(assistantTurnLeases.token, token),
      );
      const [[reply]] = await db.batch([
        db
          .insert(assistantMessages)
          .select(
            sql`
          SELECT ${message.id}, ${message.conversationId}, ${message.requestId},
            ${message.role}, ${message.messageType}, ${message.content},
            ${JSON.stringify(message.metadata)}, ${message.createdAt.getTime()}
          FROM ${assistantTurnLeases} WHERE ${ownedLease}
        `,
          )
          .returning(),
        db.delete(assistantTurnLeases).where(ownedLease),
        db
          .update(assistantConversations)
          .set({ updatedAt: message.createdAt })
          .where(
            and(
              eq(assistantConversations.id, message.conversationId),
              exists(
                db.select().from(assistantMessages).where(eq(assistantMessages.id, message.id)),
              ),
            ),
          ),
      ]);
      return reply;
    },
  };
}

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./auth.schema";

export const aiInferenceBudgets = sqliteTable("ai_inference_budgets", {
  userId: text("user_id")
    .primaryKey()
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  startedAt: integer("started_at").notNull(),
  requests: integer("requests").notNull(),
  dayStartedAt: integer("day_started_at").default(0).notNull(),
  dailyRequests: integer("daily_requests").default(0).notNull(),
});

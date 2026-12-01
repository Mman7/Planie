import { aiInferenceBudgets, createDatabase, type Database } from "@repo/database";
import { sql } from "drizzle-orm";
import type { Context } from "hono";
import type { AppEnv } from "../../config/env";
import { AppError } from "../../lib/errors";

const REQUESTS_PER_MINUTE = 20;
const WINDOW_MS = 60_000;
const REQUESTS_PER_DAY = 120;
const DAY_MS = 86_400_000;

export async function claimInference(db: Database, userId: string, now = Date.now()) {
  const startedAt = Math.floor(now / WINDOW_MS) * WINDOW_MS;
  const dayStartedAt = Math.floor(now / DAY_MS) * DAY_MS;
  const older = sql`${aiInferenceBudgets.startedAt} < ${startedAt}`;
  const olderDay = sql`${aiInferenceBudgets.dayStartedAt} < ${dayStartedAt}`;
  const [claim] = await db
    .insert(aiInferenceBudgets)
    .values({ userId, startedAt, requests: 1, dayStartedAt, dailyRequests: 1 })
    .onConflictDoUpdate({
      target: aiInferenceBudgets.userId,
      set: {
        startedAt,
        requests: sql`CASE WHEN ${older} THEN 1 ELSE ${aiInferenceBudgets.requests} + 1 END`,
        dayStartedAt,
        dailyRequests: sql`CASE WHEN ${olderDay} THEN 1 ELSE ${aiInferenceBudgets.dailyRequests} + 1 END`,
      },
      setWhere: sql`(${older} OR (${aiInferenceBudgets.startedAt} = ${startedAt} AND ${aiInferenceBudgets.requests} < ${REQUESTS_PER_MINUTE}))
        AND (${olderDay} OR (${aiInferenceBudgets.dayStartedAt} = ${dayStartedAt} AND ${aiInferenceBudgets.dailyRequests} < ${REQUESTS_PER_DAY}))`,
    })
    .returning({ userId: aiInferenceBudgets.userId });
  if (claim) return 0;

  const [budget] = await db
    .select({ day: aiInferenceBudgets.dayStartedAt, requests: aiInferenceBudgets.dailyRequests })
    .from(aiInferenceBudgets)
    .where(sql`${aiInferenceBudgets.userId} = ${userId}`);
  const resetAt =
    budget?.day === dayStartedAt && budget.requests >= REQUESTS_PER_DAY
      ? dayStartedAt + DAY_MS
      : startedAt + WINDOW_MS;
  return Math.ceil((resetAt - now) / 1000);
}

export async function requireInferenceBudget(c: Context<AppEnv>, userId: string) {
  const retryAfter = await claimInference(createDatabase(c.env.DB), userId);
  if (retryAfter) {
    c.header("Retry-After", String(retryAfter));
    throw new AppError("AI_REQUEST_LIMIT", "AI request limit reached. Try again shortly.", 429);
  }
}

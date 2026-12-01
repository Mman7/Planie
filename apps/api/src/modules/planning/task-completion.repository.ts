import { tasks } from "@repo/database";
import { TaskStatus } from "@repo/shared";
import { sql } from "drizzle-orm";

export function completedAtForStatus(status: TaskStatus, now: Date) {
  if (status !== TaskStatus.Completed) return null;
  return sql`CASE WHEN ${tasks.status} = ${TaskStatus.Completed}
    THEN COALESCE(${tasks.completedAt}, ${now.getTime()}) ELSE ${now.getTime()} END`;
}

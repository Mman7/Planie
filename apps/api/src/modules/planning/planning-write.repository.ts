import { planningWriteGuards, type Database } from "@repo/database";
import type { BatchItem } from "drizzle-orm/batch";
import { ConflictError } from "../../lib/errors";

export interface PlanningWriteScope {
  projectId: string;
  actorId: string;
}

export async function guardedWrites<T extends BatchItem<"sqlite">>(
  database: Database,
  scope: PlanningWriteScope,
  statements: T[],
) {
  try {
    const [, ...results] = await database.batch([
      database.insert(planningWriteGuards).values({ id: crypto.randomUUID(), ...scope }),
      ...statements,
    ]);
    return results;
  } catch (error) {
    if (error instanceof Error && String(error.cause).includes("planning_write_access_changed")) {
      throw new ConflictError(
        "PROJECT_ACCESS_CHANGED",
        "Reload the project to check your current access",
      );
    }
    throw error;
  }
}

import { projects, tasks, taskTimeEntries, type Database } from "@repo/database";
import { ProjectStatus } from "@repo/shared";
import { canAccessProject, projectRole } from "../projects/project-access.repository";
import { and, desc, eq, exists, ne, sql } from "drizzle-orm";
import type { TimeEntryInput } from "./time-entry.validation";

export interface TimeEntryScope {
  userId: string;
  projectId: string;
  taskId: string;
}

export function createTimeEntryRepository(db: Database, scope: TimeEntryScope) {
  const active = ne(projects.status, ProjectStatus.Archived);
  const editable = and(active, canAccessProject(db, scope.userId, true));
  const access = and(
    eq(tasks.id, scope.taskId),
    eq(tasks.projectId, scope.projectId),
    canAccessProject(db, scope.userId),
  );
  const accessible = (write = false) =>
    db
      .select({ id: tasks.id })
      .from(tasks)
      .innerJoin(projects, eq(projects.id, tasks.projectId))
      .where(and(access, write ? editable : undefined));
  return {
    async task() {
      const [record] = await db
        .select({
          actualMinutes: tasks.actualMinutes,
          role: projectRole(db, scope.userId),
          writable: sql<boolean>`${active}`.mapWith(Boolean),
        })
        .from(tasks)
        .innerJoin(projects, eq(projects.id, tasks.projectId))
        .where(access);
      return record;
    },
    list() {
      return db
        .select()
        .from(taskTimeEntries)
        .where(and(eq(taskTimeEntries.taskId, scope.taskId), exists(accessible())))
        .orderBy(desc(taskTimeEntries.date), desc(taskTimeEntries.createdAt));
    },
    async create(input: TimeEntryInput) {
      const [entry] = await db
        .insert(taskTimeEntries)
        .select(
          db
            .select({
              id: sql<string>`${crypto.randomUUID()}`.as("id"),
              taskId: tasks.id,
              userId: sql<string>`${scope.userId}`.as("user_id"),
              date: sql<string>`${input.date}`.as("date"),
              minutes: sql<number>`${input.minutes}`.as("minutes"),
              createdAt: sql<Date>`${Date.now()}`.as("created_at"),
            })
            .from(tasks)
            .innerJoin(projects, eq(projects.id, tasks.projectId))
            .where(and(access, editable)),
        )
        .returning();
      return entry;
    },
    async remove(id: string) {
      const [entry] = await db
        .delete(taskTimeEntries)
        .where(
          and(
            eq(taskTimeEntries.id, id),
            eq(taskTimeEntries.taskId, scope.taskId),
            eq(taskTimeEntries.userId, scope.userId),
            exists(accessible(true)),
          ),
        )
        .returning({ id: taskTimeEntries.id });
      return entry;
    },
  };
}

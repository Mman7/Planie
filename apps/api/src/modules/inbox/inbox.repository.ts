import { inboxItems, projectActivity, projects, tasks, type Database } from "@repo/database";
import { ProjectStatus, TaskStatus } from "@repo/shared";
import { and, desc, eq, exists, gte, lte, notInArray, ne, or, isNull } from "drizzle-orm";
import { canAccessProject } from "../projects/project-access.repository";

export function createInboxRepository(db: Database, userId: string) {
  const visible = or(
    isNull(inboxItems.projectId),
    exists(
      db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.id, inboxItems.projectId), canAccessProject(db, userId))),
    ),
  );
  const available = and(eq(inboxItems.userId, userId), visible);
  return {
    list() {
      return db
        .select()
        .from(inboxItems)
        .where(available)
        .orderBy(desc(inboxItems.createdAt), desc(inboxItems.id))
        .limit(100);
    },
    activity() {
      return db
        .select({
          id: projectActivity.id,
          projectId: projectActivity.projectId,
          projectName: projects.name,
          text: projectActivity.text,
          createdAt: projectActivity.createdAt,
        })
        .from(projectActivity)
        .innerJoin(projects, eq(projects.id, projectActivity.projectId))
        .where(canAccessProject(db, userId))
        .orderBy(desc(projectActivity.createdAt))
        .limit(15);
    },
    async markRead(id: string) {
      const [row] = await db
        .update(inboxItems)
        .set({ readAt: new Date() })
        .where(and(available, eq(inboxItems.id, id)))
        .returning({ id: inboxItems.id });
      return row;
    },
    assignedBetween(from: string, until: string) {
      return db
        .select({
          taskId: tasks.id,
          projectId: tasks.projectId,
          dueDate: tasks.dueDate,
          title: tasks.title,
        })
        .from(tasks)
        .innerJoin(projects, eq(projects.id, tasks.projectId))
        .where(
          and(
            eq(tasks.assigneeId, userId),
            gte(tasks.dueDate, from),
            lte(tasks.dueDate, until),
            ne(projects.status, ProjectStatus.Archived),
            notInArray(tasks.status, [TaskStatus.Completed, TaskStatus.Cancelled]),
            canAccessProject(db, userId),
          ),
        );
    },
    async insertItems(items: Omit<typeof inboxItems.$inferInsert, "userId" | "id">[]) {
      for (let offset = 0; offset < items.length; offset += 10) {
        await db
          .insert(inboxItems)
          .values(
            items.slice(offset, offset + 10).map((item) => ({
              ...item,
              userId,
              id: crypto.randomUUID(),
            })),
          )
          .onConflictDoNothing();
      }
    },
  };
}

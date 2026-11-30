import { projectMembers, projects, tasks, user, type Database } from "@repo/database";
import { and, eq, ne, notExists } from "drizzle-orm";

export async function deletePersonalAccount(db: Database, id: string) {
  const ownedSharedProjects = db
    .select({ id: projects.id })
    .from(projects)
    .innerJoin(projectMembers, eq(projectMembers.projectId, projects.id))
    .where(and(eq(projects.ownerId, id), ne(projectMembers.userId, id)));
  const canDelete = notExists(ownedSharedProjects);
  const [, [deleted]] = await db.batch([
    // Older local databases use a plain foreign key for task assignments.
    db
      .update(tasks)
      .set({ assigneeId: null, updatedAt: new Date() })
      .where(and(eq(tasks.assigneeId, id), canDelete)),
    db
      .delete(user)
      .where(and(eq(user.id, id), canDelete))
      .returning({ id: user.id }),
  ]);
  return deleted;
}

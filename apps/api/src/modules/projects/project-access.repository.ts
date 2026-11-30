import { projectMembers, projects, type Database } from "@repo/database";
import type { ProjectRole } from "@repo/shared";
import { and, eq, exists, or, sql } from "drizzle-orm";

function membership(db: Database, userId: string) {
  return db
    .select({ role: projectMembers.role })
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, projects.id), eq(projectMembers.userId, userId)));
}

export function projectRole(db: Database, userId: string) {
  return sql<ProjectRole | null>`case when ${projects.ownerId} = ${userId} then 'OWNER'
    else (${membership(db, userId)}) end`;
}

export function canAccessProject(db: Database, userId: string, edit = false) {
  if (edit) {
    const editor = db
      .select({ role: projectMembers.role })
      .from(projectMembers)
      .where(
        and(
          eq(projectMembers.projectId, projects.id),
          eq(projectMembers.userId, userId),
          eq(projectMembers.role, "EDITOR"),
        ),
      );
    return or(eq(projects.ownerId, userId), exists(editor));
  }
  return or(eq(projects.ownerId, userId), exists(membership(db, userId)));
}

import { comments, projects, tasks, user, type Database } from "@repo/database";
import { and, asc, eq, exists, ne, sql } from "drizzle-orm";
import { ProjectStatus } from "@repo/shared";
import { canAccessProject, projectRole } from "../projects/project-access.repository";

export interface CommentScope {
  userId: string;
  taskId: string;
  projectId: string;
}

export function createCommentRepository(db: Database, scope: CommentScope) {
  const task = and(
    eq(tasks.id, scope.taskId),
    eq(tasks.projectId, scope.projectId),
    canAccessProject(db, scope.userId),
  );
  const active = ne(projects.status, ProjectStatus.Archived);
  const editable = and(active, canAccessProject(db, scope.userId, true));
  const scopedTask = () =>
    db.select({ id: tasks.id }).from(tasks).innerJoin(projects, eq(projects.id, tasks.projectId));
  const target = (id: string) =>
    and(
      eq(comments.id, id),
      eq(comments.taskId, scope.taskId),
      eq(comments.userId, scope.userId),
      exists(scopedTask().where(and(task, editable))),
    );
  return {
    async task() {
      const [row] = await db
        .select({
          writable: sql<boolean>`${active}`.mapWith(Boolean),
          role: projectRole(db, scope.userId),
        })
        .from(tasks)
        .innerJoin(projects, eq(projects.id, tasks.projectId))
        .where(task);
      return row;
    },
    list() {
      return db
        .select({
          id: comments.id,
          userId: comments.userId,
          content: comments.content,
          createdAt: comments.createdAt,
          updatedAt: comments.updatedAt,
          author: user.name,
        })
        .from(comments)
        .innerJoin(user, eq(user.id, comments.userId))
        .where(and(eq(comments.taskId, scope.taskId), exists(scopedTask().where(task))))
        .orderBy(asc(comments.createdAt), asc(comments.id));
    },
    async create(content: string) {
      const now = Date.now();
      const [item] = await db
        .insert(comments)
        .select(
          db
            .select({
              id: sql<string>`${crypto.randomUUID()}`.as("id"),
              taskId: tasks.id,
              userId: sql<string>`${scope.userId}`.as("user_id"),
              content: sql<string>`${content}`.as("content"),
              createdAt: sql<Date>`${now}`.as("created_at"),
              updatedAt: sql<Date>`${now}`.as("updated_at"),
            })
            .from(tasks)
            .innerJoin(projects, eq(projects.id, tasks.projectId))
            .where(and(task, editable)),
        )
        .returning({ id: comments.id });
      return item;
    },
    async update(id: string, content: string) {
      const [item] = await db
        .update(comments)
        .set({ content, updatedAt: new Date() })
        .where(target(id))
        .returning({ id: comments.id });
      return item;
    },
    async remove(id: string) {
      const [item] = await db.delete(comments).where(target(id)).returning({ id: comments.id });
      return item;
    },
  };
}

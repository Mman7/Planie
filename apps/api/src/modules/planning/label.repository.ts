import { labels, projects, taskLabels, tasks, type Database } from "@repo/database";
import { and, asc, eq, exists, ne, notExists, sql } from "drizzle-orm";
import { ProjectStatus } from "@repo/shared";
import { canAccessProject, projectRole } from "../projects/project-access.repository";
import type { LabelInput } from "./label.validation";

export interface LabelScope {
  userId: string;
  projectId: string;
}

export function createLabelRepository(db: Database, { projectId, userId }: LabelScope) {
  const owned = and(eq(projects.id, projectId), canAccessProject(db, userId));
  const active = ne(projects.status, ProjectStatus.Archived);
  const writable = and(owned, active, canAccessProject(db, userId, true));
  const inProject = eq(labels.projectId, projectId);
  const owner = () => db.select({ id: projects.id }).from(projects);
  const visibleTask = (id: string) =>
    db
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.projectId, projectId)));
  const labelInProject = (id: string) => and(eq(labels.id, id), inProject);
  const pair = (taskId: string, labelId: string) =>
    and(eq(taskLabels.taskId, taskId), eq(taskLabels.labelId, labelId));

  return {
    async access(taskId: string) {
      const [record] = await db
        .select({
          editable: sql<boolean>`${active}`.mapWith(Boolean),
          role: projectRole(db, userId),
        })
        .from(projects)
        .where(and(owned, exists(visibleTask(taskId))));
      return record;
    },
    list(taskId: string) {
      const applied = exists(
        db
          .select({ id: taskLabels.labelId })
          .from(taskLabels)
          .where(and(eq(taskLabels.taskId, taskId), eq(taskLabels.labelId, labels.id))),
      );
      return db
        .select({
          id: labels.id,
          name: labels.name,
          color: labels.color,
          applied: sql<boolean>`${applied}`.mapWith(Boolean),
        })
        .from(labels)
        .where(and(inProject, exists(owner().where(owned)), exists(visibleTask(taskId))))
        .orderBy(asc(labels.name), asc(labels.id));
    },
    async create(taskId: string, input: LabelInput) {
      const [item] = await db
        .insert(labels)
        .select(
          db
            .select({
              id: sql<string>`${crypto.randomUUID()}`.as("id"),
              projectId: projects.id,
              name: sql<string>`${input.name}`.as("name"),
              color: sql<string>`${input.color}`.as("color"),
              createdAt: sql<Date>`${Date.now()}`.as("created_at"),
            })
            .from(projects)
            .where(and(writable, exists(visibleTask(taskId)))),
        )
        .returning();
      return item;
    },
    async hasLabel(labelId: string) {
      const [item] = await db
        .select({ id: labels.id })
        .from(labels)
        .where(and(labelInProject(labelId), exists(owner().where(owned))));
      return Boolean(item);
    },
    async apply(taskId: string, labelId: string) {
      const alreadyApplied = db
        .select({ id: taskLabels.labelId })
        .from(taskLabels)
        .where(pair(taskId, labelId));
      await db.insert(taskLabels).select(
        db
          .select({
            taskId: sql<string>`${taskId}`.as("task_id"),
            labelId: labels.id,
          })
          .from(labels)
          .where(
            and(
              labelInProject(labelId),
              exists(owner().where(writable)),
              exists(visibleTask(taskId)),
              notExists(alreadyApplied),
            ),
          ),
      );
    },
    async detach(taskId: string, labelId: string) {
      const label = db.select({ id: labels.id }).from(labels).where(labelInProject(labelId));
      await db
        .delete(taskLabels)
        .where(
          and(
            pair(taskId, labelId),
            exists(label),
            exists(owner().where(writable)),
            exists(visibleTask(taskId)),
          ),
        );
    },
  };
}

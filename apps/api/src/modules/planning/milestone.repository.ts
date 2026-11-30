import { milestones, projects, type Database } from "@repo/database";
import { and, asc, eq, exists, ne, sql } from "drizzle-orm";
import { ProjectStatus } from "@repo/shared";
import { canAccessProject, projectRole } from "../projects/project-access.repository";
import type { CreateMilestoneInput, UpdateMilestoneInput } from "./milestone.validation";

export interface MilestoneScope {
  userId: string;
  projectId: string;
}

export function createMilestoneRepository(db: Database, scope: MilestoneScope) {
  const owned = and(eq(projects.id, scope.projectId), canAccessProject(db, scope.userId));
  const editable = and(
    owned,
    ne(projects.status, ProjectStatus.Archived),
    canAccessProject(db, scope.userId, true),
  );
  const writable = exists(db.select({ id: projects.id }).from(projects).where(editable));
  const inProject = eq(milestones.projectId, scope.projectId);
  const target = (id: string) => and(inProject, eq(milestones.id, id), writable);
  return {
    async project() {
      const [project] = await db
        .select({
          role: projectRole(db, scope.userId),
          writable: sql<boolean>`${ne(projects.status, ProjectStatus.Archived)}`.mapWith(Boolean),
        })
        .from(projects)
        .where(owned);
      return project;
    },
    list() {
      return db
        .select()
        .from(milestones)
        .where(and(inProject, exists(db.select({ id: projects.id }).from(projects).where(owned))))
        .orderBy(asc(milestones.dueDate), asc(milestones.id));
    },
    async create(input: CreateMilestoneInput) {
      const now = new Date();
      const [item] = await db
        .insert(milestones)
        .select(
          db
            .select({
              id: sql<string>`${crypto.randomUUID()}`.as("id"),
              projectId: projects.id,
              title: sql<string>`${input.title}`.as("title"),
              description: sql<string | null>`${input.description ?? null}`.as("description"),
              dueDate: sql<string>`${input.dueDate}`.as("due_date"),
              status: sql<string>`${input.status ?? "PENDING"}`.as("status"),
              createdAt: sql<Date>`${now.getTime()}`.as("created_at"),
              updatedAt: sql<Date>`${now.getTime()}`.as("updated_at"),
            })
            .from(projects)
            .where(editable),
        )
        .returning();
      return item;
    },
    async update(id: string, input: UpdateMilestoneInput) {
      const [item] = await db
        .update(milestones)
        .set({ ...input, updatedAt: new Date() })
        .where(target(id))
        .returning();
      return item;
    },
    async remove(id: string) {
      const [item] = await db.delete(milestones).where(target(id)).returning({ id: milestones.id });
      return item;
    },
  };
}

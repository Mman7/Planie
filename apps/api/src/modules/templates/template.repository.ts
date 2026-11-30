import { projects, projectTemplates, type Database } from "@repo/database";
import { TaskStatus } from "@repo/shared";
import { and, desc, eq } from "drizzle-orm";
import {
  loadProjectSnapshot,
  projectReplacementStatements,
} from "../planning/project-snapshot.repository";
import type { TemplatePlan } from "./template.validation";

function freshIds(items: { ref: string }[]) {
  return new Map(items.map(({ ref }) => [ref, crypto.randomUUID()]));
}

export function createTemplateRepository(db: Database, ownerId: string) {
  const owned = eq(projectTemplates.ownerId, ownerId);
  const target = (id: string) => and(owned, eq(projectTemplates.id, id));
  return {
    async source(projectId: string) {
      const project = await loadProjectSnapshot(db, ownerId, projectId);
      return project?.project.accessRole === "OWNER" ? project : undefined;
    },
    list() {
      return db
        .select()
        .from(projectTemplates)
        .where(owned)
        .orderBy(desc(projectTemplates.createdAt));
    },
    async find(id: string) {
      const [row] = await db.select().from(projectTemplates).where(target(id));
      return row;
    },
    async save(name: string, plan: TemplatePlan) {
      const id = crypto.randomUUID();
      await db
        .insert(projectTemplates)
        .values({ id, ownerId, name, plan: JSON.stringify(plan), createdAt: new Date() });
      return { id, name };
    },
    async remove(id: string) {
      const [row] = await db
        .delete(projectTemplates)
        .where(target(id))
        .returning({ id: projectTemplates.id });
      return row;
    },
    async createProject(name: string, plan: TemplatePlan) {
      const projectId = crypto.randomUUID();
      const now = new Date();
      await db.batch([
        db
          .insert(projects)
          .values({ id: projectId, ownerId, name, createdAt: now, updatedAt: now }),
        ...projectReplacementStatements(db, {
          projectId,
          replacement: {
            name,
            description: plan.description,
            phases: plan.phases.map((phase) => ({
              ...phase,
              id: null,
              startDate: null,
              dueDate: null,
            })),
            tasks: plan.tasks.map((task) => ({
              ...task,
              id: null,
              phaseId: null,
              status: TaskStatus.Todo,
              startDate: null,
              dueDate: null,
            })),
          },
          phaseIds: freshIds(plan.phases),
          taskIds: freshIds(plan.tasks),
        }),
      ]);
      return { id: projectId };
    },
  };
}

import type { Database } from "@repo/database";
import { Priority } from "@repo/shared";
import { NotFoundError } from "../../lib/errors";
import type { ProjectSnapshot } from "../planning/project-snapshot.repository";
import { STARTER_TEMPLATES } from "./starter-templates";
import { createTemplateRepository } from "./template.repository";
import {
  templatePlanSchema,
  templatePrioritySchema,
  type TemplatePlan,
} from "./template.validation";

function planFromProject(project: ProjectSnapshot): TemplatePlan {
  const dependencies = new Map<string, string[]>();
  const taskIds = new Set(project.tasks.map(({ id }) => id));
  for (const edge of project.dependencies) {
    if (!taskIds.has(edge.dependsOnTaskId)) continue;
    const values = dependencies.get(edge.taskId) ?? [];
    values.push(edge.dependsOnTaskId);
    dependencies.set(edge.taskId, values);
  }
  return {
    description: project.project.description,
    phases: [...project.phases]
      .sort((a, b) => a.position - b.position)
      .map(({ id, name, description }) => ({ ref: id, name, description })),
    tasks: [...project.tasks]
      .sort((a, b) => a.position - b.position)
      .map((task) => ({
        ref: task.id,
        title: task.title,
        description: task.description,
        phaseRef: task.phaseId,
        priority: templatePrioritySchema.safeParse(task.priority).data ?? Priority.Medium,
        estimatedMinutes: task.estimatedMinutes,
        dependencies: dependencies.get(task.id) ?? [],
      })),
  };
}

function summary(
  { id, name, plan }: { id: string; name: string; plan: TemplatePlan },
  builtIn: boolean,
) {
  return { id, name, description: plan.description, taskCount: plan.tasks.length, builtIn };
}

function missingTemplate(): never {
  throw new NotFoundError("TEMPLATE_NOT_FOUND", "Template not found");
}

export function createTemplateService(db: Database, ownerId: string) {
  const repository = createTemplateRepository(db, ownerId);
  async function resolve(id: string) {
    const starter = STARTER_TEMPLATES.find((template) => template.id === id);
    if (starter) return starter;
    const row = await repository.find(id);
    if (!row) return missingTemplate();
    return { ...row, plan: templatePlanSchema.parse(JSON.parse(row.plan)) };
  }

  return {
    async list() {
      const saved = await repository.list();
      return [
        ...STARTER_TEMPLATES.map((template) => summary(template, true)),
        ...saved.map((row) =>
          summary({ ...row, plan: templatePlanSchema.parse(JSON.parse(row.plan)) }, false),
        ),
      ];
    },
    async save(projectId: string, name: string) {
      const source = await repository.source(projectId);
      if (!source) throw new NotFoundError("PROJECT_NOT_FOUND", "Project not found");
      return repository.save(name, templatePlanSchema.parse(planFromProject(source)));
    },
    async use(id: string, name?: string) {
      const template = await resolve(id);
      return repository.createProject(name ?? template.name, template.plan);
    },
    async remove(id: string) {
      return (await repository.remove(id)) ?? missingTemplate();
    },
  };
}

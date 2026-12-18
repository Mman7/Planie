import { and, eq, getTableColumns, inArray, notInArray } from "drizzle-orm";
import {
  milestones,
  phases,
  projects,
  taskDependencies,
  tasks,
  type Database,
} from "@repo/database";
import { TaskStatus } from "@repo/shared";
import type { ProjectReplacement } from "./project-planning.types";
import { canAccessProject, projectRole } from "../projects/project-access.repository";
import { completedAtForStatus } from "./task-completion.repository";

export type ProjectSnapshot = NonNullable<Awaited<ReturnType<typeof loadProjectSnapshot>>>;

interface ReplacementInput {
  projectId: string;
  replacement: ProjectReplacement;
  taskIds: Map<string, string>;
  phaseIds: Map<string, string>;
}

interface PhaseStatementsInput {
  database: Database;
  projectId: string;
  phases: ProjectReplacement["phases"];
  phaseIds: Map<string, string>;
  now: Date;
}

interface TaskStatementsInput {
  database: Database;
  projectId: string;
  tasks: ProjectReplacement["tasks"];
  taskIds: Map<string, string>;
  phaseIds: Map<string, string>;
  now: Date;
}

interface DependencyStatementsInput {
  database: Database;
  tasks: ProjectReplacement["tasks"];
  taskIds: Map<string, string>;
  allTaskIds: string[];
  now: Date;
}

function phaseStatements({
  database,
  projectId,
  phases: phasesInput,
  phaseIds,
  now,
}: PhaseStatementsInput) {
  return phasesInput.flatMap((phase, position) => {
    const id = phase.id ?? phaseIds.get(phase.ref ?? "");
    if (!id) return [];
    return [
      database
        .insert(phases)
        .values({
          id,
          projectId,
          name: phase.name,
          description: phase.description,
          position,
          startDate: phase.startDate,
          endDate: phase.dueDate,
          isOnHold: false,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: phases.id,
          set: {
            name: phase.name,
            description: phase.description,
            startDate: phase.startDate,
            endDate: phase.dueDate,
            isOnHold: phase.isOnHold ?? false,
            position,
            updatedAt: now,
          },
        }),
    ];
  });
}

function taskStatements({
  database,
  projectId,
  tasks: tasksInput,
  taskIds,
  phaseIds,
  now,
}: TaskStatementsInput) {
  return tasksInput.flatMap((task, position) => {
    const id = task.id ?? taskIds.get(task.ref ?? "");
    if (!id) return [];
    const phaseId = task.phaseId ?? phaseIds.get(task.phaseRef ?? "") ?? null;
    return [
      database
        .insert(tasks)
        .values({
          id,
          projectId,
          phaseId,
          title: task.title,
          description: task.description,
          status: task.status,
          priority: task.priority,
          estimatedMinutes: task.estimatedMinutes,
          startDate: task.startDate,
          dueDate: task.dueDate,
          position,
          actualMinutes: null,
          assigneeId: null,
          completedAt: task.status === TaskStatus.Completed ? now : null,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: tasks.id,
          set: {
            phaseId,
            title: task.title,
            description: task.description,
            status: task.status,
            completedAt: completedAtForStatus(task.status, now),
            priority: task.priority,
            estimatedMinutes: task.estimatedMinutes,
            startDate: task.startDate,
            dueDate: task.dueDate,
            position,
            updatedAt: now,
          },
        }),
    ];
  });
}

function dependencyStatements({
  database,
  tasks: replacementTasks,
  taskIds,
  allTaskIds,
  now,
}: DependencyStatementsInput) {
  const removal = allTaskIds.length
    ? [database.delete(taskDependencies).where(inArray(taskDependencies.taskId, allTaskIds))]
    : [];
  const proposedTaskIds = new Set(allTaskIds);
  const additions = replacementTasks.flatMap((task) => {
    const taskId = task.id ?? taskIds.get(task.ref ?? "");
    if (!taskId) return [];
    return task.dependencies.flatMap((dependency) => {
      const dependsOnTaskId = taskIds.get(dependency) ?? dependency;
      if (!proposedTaskIds.has(dependsOnTaskId)) return [];
      return [
        database
          .insert(taskDependencies)
          .values({
            id: crypto.randomUUID(),
            taskId,
            dependsOnTaskId,
            createdAt: now,
          })
          .onConflictDoNothing(),
      ];
    });
  });
  return [...removal, ...additions];
}

export async function loadProjectSnapshot(database: Database, ownerId: string, projectId: string) {
  const ownedProject = database
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, projectId), canAccessProject(database, ownerId)));
  const projectQuery = database
    .select({ ...getTableColumns(projects), accessRole: projectRole(database, ownerId) })
    .from(projects)
    .where(and(eq(projects.id, projectId), canAccessProject(database, ownerId)))
    .limit(1);
  // Read the project revision and dependent rows together to obtain a consistent snapshot.
  const [[project], projectPhases, projectTasks, dependencies, projectMilestones] =
    await database.batch([
      projectQuery,
      database.select().from(phases).where(inArray(phases.projectId, ownedProject)),
      database.select().from(tasks).where(inArray(tasks.projectId, ownedProject)),
      database
        .select({
          taskId: taskDependencies.taskId,
          dependsOnTaskId: taskDependencies.dependsOnTaskId,
        })
        .from(taskDependencies)
        .innerJoin(tasks, eq(tasks.id, taskDependencies.taskId))
        .where(inArray(tasks.projectId, ownedProject)),
      database
        .select()
        .from(milestones)
        .where(inArray(milestones.projectId, ownedProject))
        .orderBy(milestones.dueDate),
    ]);
  if (!project) return undefined;
  return {
    project,
    phases: projectPhases,
    tasks: projectTasks,
    dependencies,
    milestones: projectMilestones,
  };
}

// Return statements so callers can include their own guards in the same transaction.
export function projectReplacementStatements(database: Database, input: ReplacementInput) {
  const { projectId, replacement, taskIds, phaseIds } = input;
  const now = new Date();
  const allTaskIds: string[] = [];
  for (const task of replacement.tasks) {
    if (task.id) allTaskIds.push(task.id);
  }
  allTaskIds.push(...taskIds.values());
  const proposedPhaseIds = resolvedIds(replacement.phases, phaseIds);
  const proposedTaskIds = resolvedIds(replacement.tasks, taskIds);
  const projectValues = {
    updatedAt: now,
    name: replacement.name,
    description: replacement.description,
    ...(replacement.status !== undefined ? { status: replacement.status } : {}),
    ...(replacement.priority !== undefined ? { priority: replacement.priority } : {}),
    ...(replacement.startDate !== undefined ? { startDate: replacement.startDate } : {}),
    ...(replacement.dueDate !== undefined ? { dueDate: replacement.dueDate } : {}),
    ...(replacement.color !== undefined ? { color: replacement.color } : {}),
    ...(replacement.icon !== undefined ? { icon: replacement.icon } : {}),
  };
  return [
    database.update(projects).set(projectValues).where(eq(projects.id, projectId)),
    ...deletionStatements(database, projectId, proposedPhaseIds, "phases"),
    ...deletionStatements(database, projectId, proposedTaskIds, "tasks"),
    ...phaseStatements({ database, projectId, phases: replacement.phases, phaseIds, now }),
    ...taskStatements({ database, projectId, tasks: replacement.tasks, taskIds, phaseIds, now }),
    ...dependencyStatements({ database, tasks: replacement.tasks, taskIds, allTaskIds, now }),
    ...(replacement.newMilestones ?? []).map((item) =>
      database.insert(milestones).values({
        ...item,
        id: crypto.randomUUID(),
        projectId,
        createdAt: now,
        updatedAt: now,
      }),
    ),
  ];
}

function resolvedIds(
  entities: { id: string | null; ref: string | null }[],
  generatedIds: Map<string, string>,
): string[] {
  return entities.flatMap((entity) => {
    if (entity.id) return [entity.id];
    const generatedId = generatedIds.get(entity.ref ?? "");
    return generatedId ? [generatedId] : [];
  });
}

function deletionStatements(
  database: Database,
  projectId: string,
  ids: string[],
  table: "phases" | "tasks",
) {
  if (table === "phases") {
    const condition = ids.length
      ? and(eq(phases.projectId, projectId), notInArray(phases.id, ids))
      : eq(phases.projectId, projectId);
    return [database.delete(phases).where(condition)];
  }
  const condition = ids.length
    ? and(eq(tasks.projectId, projectId), notInArray(tasks.id, ids))
    : eq(tasks.projectId, projectId);
  return [database.delete(tasks).where(condition)];
}

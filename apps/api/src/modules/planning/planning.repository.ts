import { and, asc, eq, getTableColumns, ne, sql } from "drizzle-orm";
import { ProjectStatus, TaskStatus } from "@repo/shared";
import { phases, projects, taskDependencies, tasks, user, type Database } from "@repo/database";
import { canAccessProject, projectRole } from "../projects/project-access.repository";
import { completedAtForStatus } from "./task-completion.repository";
import { ConflictError } from "../../lib/errors";
import { guardedWrites, type PlanningWriteScope } from "./planning-write.repository";
import type {
  CreatePhaseInput,
  CreateTaskInput,
  UpdatePhaseInput,
  UpdateTaskInput,
} from "./planning.validation";

function mapPhaseRecord<T extends { endDate: string | null }>(phase: T) {
  return {
    ...phase,
    dueDate: phase.endDate,
  };
}

function createPhaseRepository(database: Database, actorId: string) {
  return {
    projectAccess: (ownerId: string, projectId: string) =>
      projectAccess(database, ownerId, projectId),
    async eligibleAssignee(projectId: string, userId: string) {
      const [project] = await database
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.id, projectId), canAccessProject(database, userId, true)));
      return Boolean(project);
    },
    listPhases: (projectId: string) => listPhases(database, projectId),
    createPhase: (projectId: string, input: CreatePhaseInput) =>
      createPhase(database, { projectId, actorId }, input),
    getPhase: (projectId: string, phaseId: string) => getPhase(database, projectId, phaseId),
    updatePhase: (projectId: string, phaseId: string, input: UpdatePhaseInput) =>
      updatePhase(database, { projectId, actorId }, phaseId, input),
    reorderPhases: (projectId: string, phaseIds: string[]) =>
      reorderPhases(database, { projectId, actorId }, phaseIds),
    deletePhase: (projectId: string, phaseId: string) =>
      deletePhase(database, { projectId, actorId }, phaseId),
  };
}

function createTaskRepository(database: Database, actorId: string) {
  return {
    listTasks: (projectId: string) => listTasks(database, projectId),
    reorderTasks: (projectId: string, updates: TaskOrderUpdate[]) =>
      reorderTasks(database, { projectId, actorId }, updates),
    createTask: (projectId: string, input: CreateTaskInput) =>
      createTask(database, { projectId, actorId }, input),
    getTask: (projectId: string, taskId: string) => getTask(database, projectId, taskId),
    updateTask: (projectId: string, taskId: string, input: UpdateTaskInput) =>
      updateTask(database, { projectId, actorId }, taskId, input),
    deleteTask: (projectId: string, taskId: string) =>
      deleteTask(database, { projectId, actorId }, taskId),
  };
}

function createDependencyRepository(database: Database, actorId: string) {
  return {
    taskInProject: (projectId: string, taskId: string) =>
      taskInProject(database, projectId, taskId),
    dependencies: (projectId: string) => dependencies(database, projectId),
    dependencyExists: (taskId: string, dependsOnTaskId: string) =>
      dependencyExists(database, taskId, dependsOnTaskId),
    addDependency: (projectId: string, taskId: string, dependsOnTaskId: string) =>
      addDependency(database, { projectId, actorId }, taskId, dependsOnTaskId),
    removeDependency: (projectId: string, taskId: string, dependsOnTaskId: string) =>
      removeDependency(database, { projectId, actorId }, taskId, dependsOnTaskId),
  };
}

// Planning repository that combines phase, task, and dependency repositories
export function createPlanningRepository(database: Database, actorId: string) {
  return {
    ...createPhaseRepository(database, actorId),
    ...createTaskRepository(database, actorId),
    ...createDependencyRepository(database, actorId),
    plan: (projectId: string) => projectPlan(database, actorId, projectId),
  };
}

function projectAccessQuery(database: Database, ownerId: string, projectId: string) {
  return database
    .select({
      writable: sql<boolean>`${ne(projects.status, ProjectStatus.Archived)}`.mapWith(Boolean),
      role: projectRole(database, ownerId),
    })
    .from(projects)
    .where(and(eq(projects.id, projectId), canAccessProject(database, ownerId)))
    .limit(1);
}

async function projectAccess(database: Database, ownerId: string, projectId: string) {
  const [project] = await projectAccessQuery(database, ownerId, projectId);
  return project;
}

function phaseRows(database: Database, projectId: string) {
  return database
    .select()
    .from(phases)
    .where(eq(phases.projectId, projectId))
    .orderBy(asc(phases.position), asc(phases.createdAt));
}

async function listPhases(database: Database, projectId: string) {
  const rows = await phaseRows(database, projectId);
  return rows.map(mapPhaseRecord);
}

async function projectPlan(database: Database, actorId: string, projectId: string) {
  const [[access], phaseList, taskList, links] = await database.batch([
    projectAccessQuery(database, actorId, projectId),
    phaseRows(database, projectId),
    listTasks(database, projectId),
    dependencies(database, projectId),
  ]);
  if (!access) return undefined;
  return { phases: phaseList.map(mapPhaseRecord), tasks: taskList, dependencies: links };
}

async function createPhase(database: Database, scope: PlanningWriteScope, input: CreatePhaseInput) {
  const { projectId } = scope;
  const { dueDate, endDate, ...rest } = input;
  const resolvedEndDate = dueDate !== undefined ? dueDate : endDate;
  const statement = database
    .insert(phases)
    .values({
      id: crypto.randomUUID(),
      projectId,
      ...rest,
      ...(resolvedEndDate !== undefined ? { endDate: resolvedEndDate } : {}),
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .returning();
  const [rows] = await guardedWrites(database, scope, [statement]);
  const row = rows?.[0];
  return row ? mapPhaseRecord(row) : undefined;
}

async function getPhase(database: Database, projectId: string, phaseId: string) {
  const [phase] = await database
    .select()
    .from(phases)
    .where(and(eq(phases.id, phaseId), eq(phases.projectId, projectId)))
    .limit(1);
  return phase ? mapPhaseRecord(phase) : undefined;
}

async function updatePhase(
  database: Database,
  scope: PlanningWriteScope,
  phaseId: string,
  input: UpdatePhaseInput,
) {
  const { projectId } = scope;
  const { dueDate, endDate, ...rest } = input;
  const resolvedEndDate = dueDate !== undefined ? dueDate : endDate;
  const statement = database
    .update(phases)
    .set({
      ...rest,
      ...(resolvedEndDate !== undefined ? { endDate: resolvedEndDate } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(phases.id, phaseId), eq(phases.projectId, projectId)))
    .returning();
  const [rows] = await guardedWrites(database, scope, [statement]);
  const row = rows?.[0];
  return row ? mapPhaseRecord(row) : undefined;
}

async function reorderPhases(database: Database, scope: PlanningWriteScope, phaseIds: string[]) {
  const { projectId } = scope;
  const now = new Date();
  await guardedWrites(
    database,
    scope,
    phaseIds.map((phaseId, index) =>
      database
        .update(phases)
        .set({ position: index, updatedAt: now })
        .where(and(eq(phases.id, phaseId), eq(phases.projectId, projectId))),
    ),
  );
  return listPhases(database, projectId);
}

async function deletePhase(database: Database, scope: PlanningWriteScope, phaseId: string) {
  const { projectId } = scope;
  const statement = database
    .delete(phases)
    .where(and(eq(phases.id, phaseId), eq(phases.projectId, projectId)))
    .returning({ id: phases.id });
  const [rows] = await guardedWrites(database, scope, [statement]);
  const row = rows?.[0];
  return row;
}

function listTasks(database: Database, projectId: string) {
  return database
    .select({ ...getTableColumns(tasks), assigneeName: user.name })
    .from(tasks)
    .leftJoin(user, eq(user.id, tasks.assigneeId))
    .where(eq(tasks.projectId, projectId))
    .orderBy(asc(tasks.position), asc(tasks.createdAt));
}

type TaskOrderUpdate = { id: string; phaseId: string | null; position: number };

// Writes phase membership and position for every listed task in one guarded batch
async function reorderTasks(
  database: Database,
  scope: PlanningWriteScope,
  updates: TaskOrderUpdate[],
) {
  const { projectId } = scope;
  const now = new Date();
  await guardedWrites(
    database,
    scope,
    updates.map((update) =>
      database
        .update(tasks)
        .set({ phaseId: update.phaseId, position: update.position, updatedAt: now })
        .where(and(eq(tasks.id, update.id), eq(tasks.projectId, projectId))),
    ),
  );
  return listTasks(database, projectId);
}

async function createTask(database: Database, scope: PlanningWriteScope, input: CreateTaskInput) {
  const { projectId } = scope;
  const statement = database
    .insert(tasks)
    .values({
      id: crypto.randomUUID(),
      projectId,
      ...input,
      ...(input.status === TaskStatus.Completed ? { completedAt: new Date() } : {}),
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .returning();
  const [rows] = await guardedWrites(database, scope, [statement]);
  const row = rows?.[0];
  return row ? getTask(database, projectId, row.id) : undefined;
}

async function getTask(database: Database, projectId: string, taskId: string) {
  const [task] = await database
    .select({ ...getTableColumns(tasks), assigneeName: user.name })
    .from(tasks)
    .leftJoin(user, eq(user.id, tasks.assigneeId))
    .where(and(eq(tasks.id, taskId), eq(tasks.projectId, projectId)))
    .limit(1);
  return task;
}

async function updateTask(
  database: Database,
  scope: PlanningWriteScope,
  taskId: string,
  input: UpdateTaskInput,
) {
  const { projectId } = scope;
  const now = new Date();
  const statement = database
    .update(tasks)
    .set({
      ...input,
      completedAt: input.status === undefined ? undefined : completedAtForStatus(input.status, now),
      updatedAt: now,
    })
    .where(and(eq(tasks.id, taskId), eq(tasks.projectId, projectId)))
    .returning();
  const [rows] = await guardedWrites(database, scope, [statement]);
  const row = rows?.[0];
  return row ? getTask(database, projectId, row.id) : undefined;
}

async function deleteTask(database: Database, scope: PlanningWriteScope, taskId: string) {
  const { projectId } = scope;
  const statement = database
    .delete(tasks)
    .where(and(eq(tasks.id, taskId), eq(tasks.projectId, projectId)))
    .returning({ id: tasks.id });
  const [rows] = await guardedWrites(database, scope, [statement]);
  const row = rows?.[0];
  return row;
}

async function taskInProject(database: Database, projectId: string, taskId: string) {
  const [task] = await database
    .select({ id: tasks.id })
    .from(tasks)
    .where(and(eq(tasks.id, taskId), eq(tasks.projectId, projectId)))
    .limit(1);
  return Boolean(task);
}

function dependencies(database: Database, projectId: string) {
  return database
    .select({
      id: taskDependencies.id,
      taskId: taskDependencies.taskId,
      dependsOnTaskId: taskDependencies.dependsOnTaskId,
      createdAt: taskDependencies.createdAt,
    })
    .from(taskDependencies)
    .innerJoin(tasks, eq(tasks.id, taskDependencies.taskId))
    .where(eq(tasks.projectId, projectId));
}

async function dependencyExists(database: Database, taskId: string, dependsOnTaskId: string) {
  const [dependency] = await database
    .select({ id: taskDependencies.id })
    .from(taskDependencies)
    .where(
      and(
        eq(taskDependencies.taskId, taskId),
        eq(taskDependencies.dependsOnTaskId, dependsOnTaskId),
      ),
    )
    .limit(1);
  return Boolean(dependency);
}

async function addDependency(
  database: Database,
  scope: PlanningWriteScope,
  taskId: string,
  dependsOnTaskId: string,
) {
  const statement = database
    .insert(taskDependencies)
    .values({ id: crypto.randomUUID(), taskId, dependsOnTaskId, createdAt: new Date() })
    .returning();
  const [rows] = await guardedWrites(database, scope, [statement]).catch(dependencyWriteError);
  const row = rows?.[0];
  return row;
}

function dependencyWriteError(error: unknown): never {
  const cause = error instanceof Error ? String(error.cause) : "";
  if (cause.includes("task_dependency_cycle")) {
    throw new ConflictError("CIRCULAR_DEPENDENCY", "Dependency would create a cycle");
  }
  if (cause.includes("task_dependency_scope")) {
    throw new ConflictError("INVALID_DEPENDENCY", "Both tasks must still belong to this project");
  }
  if (
    cause.includes(
      "UNIQUE constraint failed: task_dependencies.task_id, task_dependencies.depends_on_task_id",
    )
  ) {
    throw new ConflictError("DUPLICATE_DEPENDENCY", "Dependency already exists");
  }
  throw error;
}

async function removeDependency(
  database: Database,
  scope: PlanningWriteScope,
  taskId: string,
  dependsOnTaskId: string,
) {
  const statement = database
    .delete(taskDependencies)
    .where(
      and(
        eq(taskDependencies.taskId, taskId),
        eq(taskDependencies.dependsOnTaskId, dependsOnTaskId),
      ),
    )
    .returning({ id: taskDependencies.id });
  const [rows] = await guardedWrites(database, scope, [statement]);
  const row = rows?.[0];
  return row;
}

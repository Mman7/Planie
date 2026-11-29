import { and, eq, inArray, lt, notInArray } from "drizzle-orm";
import {
  phases,
  projects,
  projectAiProposals,
  taskDependencies,
  tasks,
  type Database,
} from "@repo/database";
import { TaskStatus } from "@repo/shared";
import type { TransformedProject } from "../schemas/project-ai.schema";

interface ApplyInput {
  proposalId: string;
  projectId: string;
  proposal: TransformedProject;
  taskIds: Map<string, string>;
  phaseIds: Map<string, string>;
}

interface PhaseStatementsInput {
  database: Database;
  projectId: string;
  phases: TransformedProject["phases"];
  phaseIds: Map<string, string>;
  now: Date;
}

interface TaskStatementsInput {
  database: Database;
  projectId: string;
  tasks: TransformedProject["tasks"];
  taskIds: Map<string, string>;
  phaseIds: Map<string, string>;
  now: Date;
}

interface DependencyStatementsInput {
  database: Database;
  proposal: TransformedProject;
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
  proposal,
  taskIds,
  allTaskIds,
  now,
}: DependencyStatementsInput) {
  const removal = allTaskIds.length
    ? [database.delete(taskDependencies).where(inArray(taskDependencies.taskId, allTaskIds))]
    : [];
  const additions = proposal.tasks.flatMap((task) => {
    const taskId = task.id ?? taskIds.get(task.ref ?? "");
    if (!taskId) return [];
    return task.dependencies.map((dependency) =>
      database
        .insert(taskDependencies)
        .values({
          id: crypto.randomUUID(),
          taskId,
          dependsOnTaskId: taskIds.get(dependency) ?? dependency,
          createdAt: now,
        })
        .onConflictDoNothing(),
    );
  });
  return [...removal, ...additions];
}

async function loadProject(database: Database, ownerId: string, projectId: string) {
  const [project] = await database
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.ownerId, ownerId)))
    .limit(1);
  if (!project) return undefined;
  const [projectPhases, projectTasks, dependencies] = await Promise.all([
    database.select().from(phases).where(eq(phases.projectId, projectId)),
    database.select().from(tasks).where(eq(tasks.projectId, projectId)),
    database
      .select({
        taskId: taskDependencies.taskId,
        dependsOnTaskId: taskDependencies.dependsOnTaskId,
      })
      .from(taskDependencies)
      .innerJoin(tasks, eq(tasks.id, taskDependencies.taskId))
      .where(eq(tasks.projectId, projectId)),
  ]);
  return { project, phases: projectPhases, tasks: projectTasks, dependencies };
}

async function applyProposal(database: Database, input: ApplyInput): Promise<void> {
  const { proposalId, projectId, proposal, taskIds, phaseIds } = input;
  const now = new Date();
  const allTaskIds = [
    ...proposal.tasks.flatMap((task) => (task.id ? [task.id] : [])),
    ...taskIds.values(),
  ];
  const proposedPhaseIds = resolvedIds(proposal.phases, phaseIds);
  const proposedTaskIds = resolvedIds(proposal.tasks, taskIds);
  const projectValues = {
    updatedAt: now,
    name: proposal.name,
    description: proposal.description,
    ...(proposal.status !== undefined ? { status: proposal.status } : {}),
    ...(proposal.priority !== undefined ? { priority: proposal.priority } : {}),
    ...(proposal.startDate !== undefined ? { startDate: proposal.startDate } : {}),
    ...(proposal.dueDate !== undefined ? { dueDate: proposal.dueDate } : {}),
    ...(proposal.color !== undefined ? { color: proposal.color } : {}),
    ...(proposal.icon !== undefined ? { icon: proposal.icon } : {}),
  };
  const statements = [
    database.update(projects).set(projectValues).where(eq(projects.id, projectId)),
    ...deletionStatements(database, projectId, proposedPhaseIds, "phases"),
    ...deletionStatements(database, projectId, proposedTaskIds, "tasks"),
    ...phaseStatements({ database, projectId, phases: proposal.phases, phaseIds, now }),
    ...taskStatements({ database, projectId, tasks: proposal.tasks, taskIds, phaseIds, now }),
    ...dependencyStatements({ database, proposal, taskIds, allTaskIds, now }),
    database.delete(projectAiProposals).where(eq(projectAiProposals.id, proposalId)),
  ];
  await database.batch(statements as unknown as Parameters<Database["batch"]>[0]);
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

export function createProjectAiRepository(database: Database) {
  return {
    load: (ownerId: string, projectId: string) => loadProject(database, ownerId, projectId),
    async saveProposal(input: {
      id: string;
      ownerId: string;
      projectId: string;
      originalSnapshot: string;
      proposal: TransformedProject;
      expiresAt: number;
    }) {
      await database.delete(projectAiProposals).where(lt(projectAiProposals.expiresAt, Date.now()));
      await database.insert(projectAiProposals).values({
        ...input,
        proposal: JSON.stringify(input.proposal),
        createdAt: new Date(),
      });
    },
    async findProposal(ownerId: string, projectId: string, proposalId: string) {
      const [proposal] = await database
        .select()
        .from(projectAiProposals)
        .where(
          and(
            eq(projectAiProposals.id, proposalId),
            eq(projectAiProposals.ownerId, ownerId),
            eq(projectAiProposals.projectId, projectId),
          ),
        )
        .limit(1);
      return proposal;
    },
    async rejectProposal(ownerId: string, projectId: string, proposalId: string) {
      await database
        .delete(projectAiProposals)
        .where(
          and(
            eq(projectAiProposals.id, proposalId),
            eq(projectAiProposals.ownerId, ownerId),
            eq(projectAiProposals.projectId, projectId),
          ),
        );
    },
    apply: (input: ApplyInput) => applyProposal(database, input),
  };
}

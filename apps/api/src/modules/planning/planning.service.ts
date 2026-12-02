import type { Database } from "@repo/database";
import { validateTaskDependency } from "@repo/scheduling-engine";
import { validateDateRange, validatePhaseDateRange } from "@repo/shared";
import { ConflictError, ForbiddenError, NotFoundError } from "../../lib/errors";
import { createPlanningRepository } from "./planning.repository";
import type {
  CreatePhaseInput,
  CreateTaskInput,
  ReorderTasksInput,
  UpdatePhaseInput,
  UpdateTaskInput,
} from "./planning.validation";

const PROJECT_NOT_FOUND = "Project not found";
const RESOURCE_NOT_FOUND = "Planning item not found";

type PlanningRepository = ReturnType<typeof createPlanningRepository>;

export function createPlanningService(database: Database) {
  const repository = (actorId: string) => createPlanningRepository(database, actorId);
  return {
    async plan(actorId: string, projectId: string) {
      const plan = await repository(actorId).plan(projectId);
      if (!plan) throw new NotFoundError("PROJECT_NOT_FOUND", PROJECT_NOT_FOUND);
      return plan;
    },
    listPhases: (ownerId: string, projectId: string) =>
      listPhases(repository(ownerId), ownerId, projectId),
    createPhase: (ownerId: string, projectId: string, input: CreatePhaseInput) =>
      createPhase(repository(ownerId), ownerId, projectId, input),
    getPhase: (ownerId: string, projectId: string, phaseId: string) =>
      getPhase(repository(ownerId), ownerId, projectId, phaseId),
    updatePhase: (ownerId: string, projectId: string, phaseId: string, input: UpdatePhaseInput) =>
      updatePhase(repository(ownerId), { ownerId, projectId, phaseId, input }),
    reorderPhases: (ownerId: string, projectId: string, phaseIds: string[]) =>
      reorderPhases(repository(ownerId), ownerId, projectId, phaseIds),
    deletePhase: (ownerId: string, projectId: string, phaseId: string) =>
      deletePhase(repository(ownerId), ownerId, projectId, phaseId),
    listTasks: (ownerId: string, projectId: string) =>
      listTasks(repository(ownerId), ownerId, projectId),
    reorderTasks: (ownerId: string, projectId: string, input: ReorderTasksInput) =>
      reorderTasks(repository(ownerId), ownerId, projectId, input),
    createTask: (ownerId: string, projectId: string, input: CreateTaskInput) =>
      createTask(repository(ownerId), ownerId, projectId, input),
    getTask: (ownerId: string, projectId: string, taskId: string) =>
      getTask(repository(ownerId), ownerId, projectId, taskId),
    updateTask: (ownerId: string, projectId: string, taskId: string, input: UpdateTaskInput) =>
      updateTask(repository(ownerId), { ownerId, projectId, taskId, input }),
    deleteTask: (ownerId: string, projectId: string, taskId: string) =>
      deleteTask(repository(ownerId), ownerId, projectId, taskId),
    listDependencies: (ownerId: string, projectId: string) =>
      listDependencies(repository(ownerId), ownerId, projectId),
    addDependency: (ownerId: string, projectId: string, taskId: string, dependsOnTaskId: string) =>
      addDependency(repository(ownerId), { ownerId, projectId, taskId, dependsOnTaskId }),
    removeDependency: (
      ownerId: string,
      projectId: string,
      taskId: string,
      dependsOnTaskId: string,
    ) => removeDependency(repository(ownerId), { ownerId, projectId, taskId, dependsOnTaskId }),
  };
}

async function ensureProject(
  repository: PlanningRepository,
  ownerId: string,
  projectId: string,
  write = false,
) {
  const project = await repository.projectAccess(ownerId, projectId);
  if (!project) throw new NotFoundError("PROJECT_NOT_FOUND", PROJECT_NOT_FOUND);
  if (write && project.role === "VIEWER")
    throw new ForbiddenError("Viewers cannot change the plan");
  if (write && !project.writable)
    throw new ConflictError("PROJECT_ARCHIVED", "Restore the project before editing it");
}

function missingPlanningItem(): never {
  throw new NotFoundError("PLANNING_ITEM_NOT_FOUND", RESOURCE_NOT_FOUND);
}

function assertValidPhaseDates(startDate?: string | null, dueDate?: string | null) {
  const result = validatePhaseDateRange(startDate, dueDate);
  if (!result.valid) {
    throw new ConflictError("INVALID_DATE_RANGE", result.error ?? "Invalid phase date range");
  }
}

function assertValidTaskDates(startDate?: string | null, dueDate?: string | null) {
  const result = validateDateRange(startDate, dueDate);
  if (!result.valid) {
    throw new ConflictError("INVALID_DATE_RANGE", result.error ?? "Invalid task date range");
  }
}

async function ensurePhaseInProject(
  repository: PlanningRepository,
  projectId: string,
  phaseId: string | null | undefined,
) {
  if (!phaseId) return;
  const phase = await repository.getPhase(projectId, phaseId);
  if (!phase) {
    throw new ConflictError("INVALID_PHASE", "Phase does not belong to this project");
  }
}

async function ensureAssignee(
  repository: PlanningRepository,
  projectId: string,
  userId?: string | null,
) {
  if (userId && !(await repository.eligibleAssignee(projectId, userId)))
    throw new ConflictError("INVALID_ASSIGNEE", "Choose the owner or an editor on this project");
}

async function listPhases(repository: PlanningRepository, ownerId: string, projectId: string) {
  await ensureProject(repository, ownerId, projectId);
  return repository.listPhases(projectId);
}

async function createPhase(
  repository: PlanningRepository,
  ownerId: string,
  projectId: string,
  input: CreatePhaseInput,
) {
  await ensureProject(repository, ownerId, projectId, true);
  assertValidPhaseDates(input.startDate, input.dueDate ?? input.endDate);
  let position = input.position;
  if (position === undefined) {
    const existing = await repository.listPhases(projectId);
    position = existing.reduce((max, item) => Math.max(max, item.position + 1), 0);
  }
  return repository.createPhase(projectId, { ...input, position });
}

async function getPhase(
  repository: PlanningRepository,
  ownerId: string,
  projectId: string,
  phaseId: string,
) {
  await ensureProject(repository, ownerId, projectId);
  return (await repository.getPhase(projectId, phaseId)) ?? missingPlanningItem();
}

async function updatePhase(
  repository: PlanningRepository,
  {
    ownerId,
    projectId,
    phaseId,
    input,
  }: {
    ownerId: string;
    projectId: string;
    phaseId: string;
    input: UpdatePhaseInput;
  },
) {
  await ensureProject(repository, ownerId, projectId, true);
  const current = (await repository.getPhase(projectId, phaseId)) ?? missingPlanningItem();
  const nextStart = input.startDate !== undefined ? input.startDate : current.startDate;
  const requestedEnd = input.dueDate !== undefined ? input.dueDate : input.endDate;
  const nextEnd = requestedEnd !== undefined ? requestedEnd : current.endDate;
  assertValidPhaseDates(nextStart, nextEnd);
  return (await repository.updatePhase(projectId, phaseId, input)) ?? missingPlanningItem();
}

async function reorderPhases(
  repository: PlanningRepository,
  ownerId: string,
  projectId: string,
  phaseIds: string[],
) {
  await ensureProject(repository, ownerId, projectId, true);
  const existing = await repository.listPhases(projectId);
  const existingIds = new Set(existing.map((phase) => phase.id));
  const uniqueIds = new Set(phaseIds);
  if (
    uniqueIds.size !== phaseIds.length ||
    uniqueIds.size !== existingIds.size ||
    phaseIds.some((id) => !existingIds.has(id))
  ) {
    throw new ConflictError(
      "INVALID_PHASE_ORDER",
      "Include each phase in this project exactly once",
    );
  }
  return repository.reorderPhases(projectId, phaseIds);
}

function assertUniqueTaskGroups(groups: ReorderTasksInput["groups"], taskIds: string[]) {
  const phaseKeys = groups.map((group) => group.phaseId);
  if (new Set(phaseKeys).size !== phaseKeys.length || new Set(taskIds).size !== taskIds.length) {
    throw new ConflictError("INVALID_TASK_ORDER", "Each phase group and task may appear only once");
  }
}

// Validates the full target order of the affected phases; dates and status are not touched
async function reorderTasks(
  repository: PlanningRepository,
  ownerId: string,
  projectId: string,
  input: ReorderTasksInput,
) {
  await ensureProject(repository, ownerId, projectId, true);
  const { groups } = input;
  const taskIds = groups.flatMap((group) => group.taskIds);
  assertUniqueTaskGroups(groups, taskIds);

  const [phaseList, taskList] = await Promise.all([
    repository.listPhases(projectId),
    repository.listTasks(projectId),
  ]);
  const phaseIds = new Set(phaseList.map((phase) => phase.id));
  const taskIdSet = new Set(taskList.map((task) => task.id));
  const outsideProject =
    groups.some((group) => group.phaseId !== null && !phaseIds.has(group.phaseId)) ||
    taskIds.some((taskId) => !taskIdSet.has(taskId));
  if (outsideProject) {
    throw new ConflictError("INVALID_TASK_ORDER", "Tasks and phases must belong to this project");
  }

  const affected = new Set(groups.map((group) => group.phaseId));
  const listed = new Set(taskIds);
  const silentlyDetached = taskList.some(
    (task) => affected.has(task.phaseId ?? null) && !listed.has(task.id),
  );
  if (silentlyDetached) {
    throw new ConflictError(
      "INVALID_TASK_ORDER",
      "Include every task from the affected phases; tasks cannot be removed silently",
    );
  }

  const updates = groups.flatMap((group) =>
    group.taskIds.map((taskId, index) => ({
      id: taskId,
      phaseId: group.phaseId,
      position: index,
    })),
  );
  return repository.reorderTasks(projectId, updates);
}

async function deletePhase(
  repository: PlanningRepository,
  ownerId: string,
  projectId: string,
  phaseId: string,
) {
  await ensureProject(repository, ownerId, projectId, true);
  return (await repository.deletePhase(projectId, phaseId)) ?? missingPlanningItem();
}

async function listTasks(repository: PlanningRepository, ownerId: string, projectId: string) {
  await ensureProject(repository, ownerId, projectId);
  return repository.listTasks(projectId);
}

async function createTask(
  repository: PlanningRepository,
  ownerId: string,
  projectId: string,
  input: CreateTaskInput,
) {
  await ensureProject(repository, ownerId, projectId, true);
  assertValidTaskDates(input.startDate, input.dueDate);
  await ensurePhaseInProject(repository, projectId, input.phaseId);
  await ensureAssignee(repository, projectId, input.assigneeId);
  return repository.createTask(projectId, input);
}

async function getTask(
  repository: PlanningRepository,
  ownerId: string,
  projectId: string,
  taskId: string,
) {
  await ensureProject(repository, ownerId, projectId);
  return (await repository.getTask(projectId, taskId)) ?? missingPlanningItem();
}

async function updateTask(
  repository: PlanningRepository,
  {
    ownerId,
    projectId,
    taskId,
    input,
  }: {
    ownerId: string;
    projectId: string;
    taskId: string;
    input: UpdateTaskInput;
  },
) {
  await ensureProject(repository, ownerId, projectId, true);
  const current = (await repository.getTask(projectId, taskId)) ?? missingPlanningItem();
  const nextStart = input.startDate !== undefined ? input.startDate : current.startDate;
  const nextDue = input.dueDate !== undefined ? input.dueDate : current.dueDate;
  assertValidTaskDates(nextStart, nextDue);
  if (input.assigneeId !== current.assigneeId)
    await ensureAssignee(repository, projectId, input.assigneeId);
  if (input.phaseId !== undefined) {
    await ensurePhaseInProject(repository, projectId, input.phaseId);
  }
  return (await repository.updateTask(projectId, taskId, input)) ?? missingPlanningItem();
}

async function deleteTask(
  repository: PlanningRepository,
  ownerId: string,
  projectId: string,
  taskId: string,
) {
  await ensureProject(repository, ownerId, projectId, true);
  return (await repository.deleteTask(projectId, taskId)) ?? missingPlanningItem();
}

async function listDependencies(
  repository: PlanningRepository,
  ownerId: string,
  projectId: string,
) {
  await ensureProject(repository, ownerId, projectId);
  return repository.dependencies(projectId);
}

async function addDependency(
  repository: PlanningRepository,
  {
    ownerId,
    projectId,
    taskId,
    dependsOnTaskId,
  }: {
    ownerId: string;
    projectId: string;
    taskId: string;
    dependsOnTaskId: string;
  },
) {
  await ensureProject(repository, ownerId, projectId, true);
  const [projectTasks, existingDependencies] = await Promise.all([
    repository.listTasks(projectId),
    repository.dependencies(projectId),
  ]);
  const validation = validateTaskDependency({
    taskId,
    dependsOnTaskId,
    tasks: projectTasks,
    existingDependencies,
  });
  if (!validation.valid) {
    throw new ConflictError(
      validation.code ?? "INVALID_DEPENDENCY",
      validation.message ?? "Invalid dependency",
    );
  }
  return repository.addDependency(projectId, taskId, dependsOnTaskId);
}

async function removeDependency(
  repository: PlanningRepository,
  {
    ownerId,
    projectId,
    taskId,
    dependsOnTaskId,
  }: {
    ownerId: string;
    projectId: string;
    taskId: string;
    dependsOnTaskId: string;
  },
) {
  await ensureProject(repository, ownerId, projectId, true);
  if (
    !(await repository.taskInProject(projectId, taskId)) ||
    !(await repository.taskInProject(projectId, dependsOnTaskId))
  )
    throw new NotFoundError("TASK_NOT_FOUND", "Task not found");
  return (
    (await repository.removeDependency(projectId, taskId, dependsOnTaskId)) ?? missingPlanningItem()
  );
}

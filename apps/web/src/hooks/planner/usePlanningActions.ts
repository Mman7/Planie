import type { Dispatch, SetStateAction } from "react";
import { PhaseStatus, TaskStatus } from "@repo/shared";
import {
  addDependency as addDependencyApi,
  createPhase,
  createTask,
  deletePhase,
  deleteTask,
  recomputeProjectDerivedState,
  removeDependency as removeDependencyApi,
  reorderPhases as reorderPhasesApi,
  toTask,
  updatePhase as updatePhaseApi,
  updateTask as updateTaskApi,
} from "@/lib/api";
import type {
  CreatePhasePayload,
  CreateTaskPayload,
  Project,
  Task,
  UpdatePhasePayload,
  UpdateTaskPayload,
} from "@/lib/planner-types";

function usePhaseActions(
  projectId: string,
  updateTargetProject: (projectId: string, updater: (item: Project) => Project) => void,
) {
  const addPhase = async (input: CreatePhasePayload) => {
    if (!projectId) return "";
    const created = await createPhase(projectId, input);
    updateTargetProject(projectId, (item) => ({
      ...item,
      phases: [
        ...item.phases,
        {
          id: created.id,
          projectId,
          name: created.name,
          description: created.description ?? null,
          position: created.position,
          startDate: created.startDate,
          dueDate: created.dueDate ?? created.endDate,
          isOnHold: Boolean(created.isOnHold),
          status: PhaseStatus.NotStarted,
          progress: 0,
          tone: "teal",
          tasks: [],
        },
      ],
    }));
    return created.id;
  };
  const updatePhase = async (phaseId: string, input: UpdatePhasePayload) => {
    if (!projectId) return;
    const updated = await updatePhaseApi(projectId, phaseId, input);
    updateTargetProject(projectId, (item) => ({
      ...item,
      phases: item.phases.map((phase) =>
        phase.id === phaseId
          ? {
              ...phase,
              name: updated.name,
              description: updated.description ?? null,
              startDate: updated.startDate,
              dueDate: updated.dueDate ?? updated.endDate,
              isOnHold: Boolean(updated.isOnHold),
            }
          : phase,
      ),
    }));
  };
  const reorderPhases = async (phaseIds: string[]) => {
    if (!projectId) return;
    const reordered = await reorderPhasesApi(projectId, phaseIds);
    const positionById = new Map(reordered.map((phase) => [phase.id, phase.position]));
    updateTargetProject(projectId, (item) => ({
      ...item,
      phases: [...item.phases]
        .map((phase) => ({ ...phase, position: positionById.get(phase.id) ?? phase.position }))
        .sort((a, b) => a.position - b.position),
    }));
  };
  const removePhase = async (phaseId: string) => {
    if (!projectId) return;
    await deletePhase(projectId, phaseId);
    updateTargetProject(projectId, (item) => removePhaseFromProject(item, phaseId));
  };
  return { addPhase, updatePhase, reorderPhases, removePhase };
}

export function usePlanningActions(
  project: Project,
  setProjects: Dispatch<SetStateAction<Project[]>>,
) {
  const updateTargetProject = (projectId: string, updater: (item: Project) => Project) => {
    setProjects((current) =>
      current.map((item) =>
        item.id === projectId ? recomputeProjectDerivedState(updater(item)) : item,
      ),
    );
  };
  const phaseActions = usePhaseActions(project.id, updateTargetProject);
  const addTask = async (projectId: string, input: CreateTaskPayload) => {
    const targetProjectId = projectId || project.id;
    if (!targetProjectId) return;
    const created = await createTask(targetProjectId, input);
    const mapped = toTask(created, targetProjectId);
    updateTargetProject(targetProjectId, (item) => addTaskToProject(item, mapped));
  };
  const toggleTask = async (task: Task) => {
    const targetProjectId = task.projectId || project.id;
    if (!targetProjectId) return;
    const nextStatus =
      task.status === TaskStatus.Completed ? TaskStatus.Todo : TaskStatus.Completed;
    const updated = await updateTaskApi(targetProjectId, task.id, { status: nextStatus });
    updateTargetProject(targetProjectId, (item) =>
      replaceTaskInProject(item, toTask(updated, targetProjectId)),
    );
  };
  const updateTaskDetails = async (task: Task, input: UpdateTaskPayload) => {
    const targetProjectId = task.projectId || project.id;
    if (!targetProjectId) return;
    const updated = await updateTaskApi(targetProjectId, task.id, input);
    updateTargetProject(targetProjectId, (item) =>
      replaceTaskInProject(item, toTask(updated, targetProjectId)),
    );
  };
  const removeTask = async (task: Task) => {
    const targetProjectId = task.projectId || project.id;
    if (!targetProjectId) return;
    await deleteTask(targetProjectId, task.id);
    updateTargetProject(targetProjectId, (item) => removeTaskFromProject(item, task.id));
  };
  const addTaskDependency = async (taskId: string, dependsOnTaskId: string) => {
    if (!project.id) return;
    const created = await addDependencyApi(project.id, taskId, dependsOnTaskId);
    updateTargetProject(project.id, (item) => ({
      ...item,
      dependencies: [
        ...item.dependencies,
        {
          id: created.id,
          taskId: created.taskId,
          dependsOnTaskId: created.dependsOnTaskId,
          createdAt: created.createdAt
            ? new Date(created.createdAt).toISOString()
            : new Date().toISOString(),
        },
      ],
    }));
  };
  const removeTaskDependency = async (taskId: string, dependsOnTaskId: string) => {
    if (!project.id) return;
    await removeDependencyApi(project.id, taskId, dependsOnTaskId);
    updateTargetProject(project.id, (item) => ({
      ...item,
      dependencies: item.dependencies.filter(
        (dep) => !(dep.taskId === taskId && dep.dependsOnTaskId === dependsOnTaskId),
      ),
    }));
  };
  return {
    ...phaseActions,
    addTask,
    toggleTask,
    updateTaskDetails,
    removeTask,
    addTaskDependency,
    removeTaskDependency,
  };
}

function addTaskToProject(project: Project, task: Task): Project {
  if (!task.phaseId) {
    return {
      ...project,
      unassignedTasks: [...project.unassignedTasks, task],
    };
  }
  const hasPhase = project.phases.some((phase) => phase.id === task.phaseId);
  if (!hasPhase) {
    return {
      ...project,
      unassignedTasks: [...project.unassignedTasks, { ...task, phaseId: null }],
    };
  }
  return {
    ...project,
    phases: project.phases.map((phase) =>
      phase.id === task.phaseId ? { ...phase, tasks: [...phase.tasks, task] } : phase,
    ),
  };
}

function replaceTaskInProject(project: Project, updated: Task): Project {
  let replaced = false;
  const phases = project.phases.map((phase) => {
    if (phase.id !== updated.phaseId) {
      return { ...phase, tasks: phase.tasks.filter((task) => task.id !== updated.id) };
    }
    const tasks = phase.tasks.map((task) => {
      if (task.id !== updated.id) return task;
      replaced = true;
      return updated;
    });
    return { ...phase, tasks };
  });
  const unassignedTasks = [...project.unassignedTasks];
  const unassignedIndex = unassignedTasks.findIndex((task) => task.id === updated.id);
  if (unassignedIndex >= 0) {
    if (updated.phaseId) unassignedTasks.splice(unassignedIndex, 1);
    else {
      unassignedTasks[unassignedIndex] = updated;
      replaced = true;
    }
  }
  const nextProject = { ...project, phases, unassignedTasks };
  return replaced ? nextProject : addTaskToProject(nextProject, updated);
}

function removePhaseFromProject(project: Project, phaseId: string): Project {
  const removedPhase = project.phases.find((phase) => phase.id === phaseId);
  if (!removedPhase) return project;
  const unassignedFromPhase = removedPhase.tasks.map((task) => ({ ...task, phaseId: null }));
  return {
    ...project,
    phases: project.phases.filter((phase) => phase.id !== phaseId),
    unassignedTasks: [...project.unassignedTasks, ...unassignedFromPhase],
  };
}

function removeTaskFromProject(project: Project, taskId: string): Project {
  return {
    ...project,
    phases: project.phases.map((phase) => ({
      ...phase,
      tasks: phase.tasks.filter((task) => task.id !== taskId),
    })),
    unassignedTasks: project.unassignedTasks.filter((task) => task.id !== taskId),
    dependencies: project.dependencies.filter(
      (dep) => dep.taskId !== taskId && dep.dependsOnTaskId !== taskId,
    ),
  };
}

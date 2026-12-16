import { Hono } from "hono";
import type { AppEnv } from "../../config/env";
import { validatedJson } from "../../lib/request";
import * as controller from "./planning.controller";
import {
  createPhaseSchema,
  createTaskSchema,
  dependencySchema,
  reorderPhasesSchema,
  reorderTasksSchema,
  updatePhaseSchema,
  updateTaskSchema,
} from "./planning.validation";
export const planningRoutes = new Hono<AppEnv>();
const PHASE_PATH = "/:projectId/phases";
const TASK_PATH = "/:projectId/tasks";
planningRoutes.get("/:projectId/plan", controller.getPlan);
planningRoutes.get(PHASE_PATH, controller.listPhases);
planningRoutes.post(PHASE_PATH, validatedJson(createPhaseSchema), controller.createPhase);
planningRoutes.patch(
  `${PHASE_PATH}/reorder`,
  validatedJson(reorderPhasesSchema),
  controller.reorderPhases,
);
planningRoutes.get(`${PHASE_PATH}/:phaseId`, controller.getPhase);
planningRoutes.patch(
  `${PHASE_PATH}/:phaseId`,
  validatedJson(updatePhaseSchema),
  controller.updatePhase,
);
planningRoutes.delete(`${PHASE_PATH}/:phaseId`, controller.deletePhase);
planningRoutes.get(TASK_PATH, controller.listTasks);
planningRoutes.post(TASK_PATH, validatedJson(createTaskSchema), controller.createTask);
planningRoutes.patch(
  `${TASK_PATH}/reorder`,
  validatedJson(reorderTasksSchema),
  controller.reorderTasks,
);
planningRoutes.get(`${TASK_PATH}/:taskId`, controller.getTask);
planningRoutes.patch(
  `${TASK_PATH}/:taskId`,
  validatedJson(updateTaskSchema),
  controller.updateTask,
);
planningRoutes.delete(`${TASK_PATH}/:taskId`, controller.deleteTask);
planningRoutes.get("/:projectId/dependencies", controller.listDependencies);
planningRoutes.post(
  `${TASK_PATH}/:taskId/dependencies`,
  validatedJson(dependencySchema),
  controller.addDependency,
);
planningRoutes.delete(
  `${TASK_PATH}/:taskId/dependencies`,
  validatedJson(dependencySchema),
  controller.removeDependency,
);

import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { AppEnv } from "../../config/env";
import {
  createProject,
  deleteProject,
  getProject,
  listProjects,
  updateProject,
} from "./project.controller";
import {
  confirmProjectTransformation,
  generateProjectTransformation,
  rejectProjectTransformation,
} from "../ai/controllers/project-ai.controller";

export const projectRoutes = new Hono<AppEnv>();
const PROJECT_PATH = "/:projectId";

projectRoutes.get("/", listProjects);
projectRoutes.post("/", createProject);
projectRoutes.get(PROJECT_PATH, getProject);
projectRoutes.patch(PROJECT_PATH, updateProject);
projectRoutes.delete(PROJECT_PATH, deleteProject);
projectRoutes.post(
  `${PROJECT_PATH}/ai/transform`,
  bodyLimit({ maxSize: 32_000 }),
  generateProjectTransformation,
);
projectRoutes.post(
  `${PROJECT_PATH}/ai/transform/confirm`,
  bodyLimit({ maxSize: 1_000 }),
  confirmProjectTransformation,
);
projectRoutes.post(
  `${PROJECT_PATH}/ai/transform/reject`,
  bodyLimit({ maxSize: 1_000 }),
  rejectProjectTransformation,
);

import { Hono } from "hono";
import type { AppEnv } from "../../config/env";
import { limitRequestBody } from "../../middleware/request-policy";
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
  limitRequestBody(32_000),
  generateProjectTransformation,
);
projectRoutes.post(
  `${PROJECT_PATH}/ai/transform/confirm`,
  limitRequestBody(1_000),
  confirmProjectTransformation,
);
projectRoutes.post(
  `${PROJECT_PATH}/ai/transform/reject`,
  limitRequestBody(1_000),
  rejectProjectTransformation,
);

import { Hono } from "hono";
import type { AppEnv } from "../../config/env";
import { applyLabel, createLabel, detachLabel, listLabels } from "./label.controller";

const LABELS = "/:projectId/tasks/:taskId/labels";
export const labelRoutes = new Hono<AppEnv>();
labelRoutes.get(LABELS, listLabels);
labelRoutes.post(LABELS, createLabel);
labelRoutes.put(`${LABELS}/:labelId`, applyLabel);
labelRoutes.delete(`${LABELS}/:labelId`, detachLabel);

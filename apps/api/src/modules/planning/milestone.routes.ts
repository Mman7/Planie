import { Hono } from "hono";
import type { AppEnv } from "../../config/env";
import {
  createMilestone,
  deleteMilestone,
  listMilestones,
  updateMilestone,
} from "./milestone.controller";

const MILESTONES = "/:projectId/milestones";
export const milestoneRoutes = new Hono<AppEnv>();
milestoneRoutes.get(MILESTONES, listMilestones);
milestoneRoutes.post(MILESTONES, createMilestone);
milestoneRoutes.patch(`${MILESTONES}/:milestoneId`, updateMilestone);
milestoneRoutes.delete(`${MILESTONES}/:milestoneId`, deleteMilestone);

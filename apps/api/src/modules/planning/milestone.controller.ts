import { readJson } from "../../lib/request";
import { createDatabase } from "@repo/database";
import type { Context } from "hono";
import type { AppEnv } from "../../config/env";
import { successResponse } from "../../lib/response";
import { requireUserId } from "../auth/auth.session";
import { createMilestoneService } from "./milestone.service";
import { createMilestoneSchema, updateMilestoneSchema } from "./milestone.validation";

async function service(c: Context<AppEnv>) {
  const userId = await requireUserId(c);
  return createMilestoneService(createDatabase(c.env.DB), {
    userId,
    projectId: c.req.param("projectId") ?? "",
  });
}

export async function listMilestones(c: Context<AppEnv>) {
  return c.json(successResponse(await (await service(c)).list()));
}

export async function createMilestone(c: Context<AppEnv>) {
  const milestones = await service(c);
  return c.json(
    successResponse(await milestones.create(createMilestoneSchema.parse(await readJson(c)))),
    201,
  );
}

export async function updateMilestone(c: Context<AppEnv>) {
  const milestones = await service(c);
  const id = c.req.param("milestoneId") ?? "";
  return c.json(
    successResponse(await milestones.update(id, updateMilestoneSchema.parse(await readJson(c)))),
  );
}

export async function deleteMilestone(c: Context<AppEnv>) {
  const milestones = await service(c);
  return c.json(successResponse(await milestones.remove(c.req.param("milestoneId") ?? "")));
}

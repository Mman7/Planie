import { readJson } from "../../lib/request";
import { createDatabase } from "@repo/database";
import type { Context } from "hono";
import type { AppEnv } from "../../config/env";
import { successResponse } from "../../lib/response";
import { requireUserId } from "../auth/auth.session";
import { createLabelService } from "./label.service";
import { labelSchema } from "./label.validation";

async function service(c: Context<AppEnv>) {
  const userId = await requireUserId(c);
  const projectId = c.req.param("projectId") ?? "";
  return createLabelService(
    createDatabase(c.env.DB),
    { projectId, userId },
    c.req.param("taskId") ?? "",
  );
}

export async function listLabels(c: Context<AppEnv>) {
  return c.json(successResponse(await (await service(c)).list()));
}

export async function createLabel(c: Context<AppEnv>) {
  const labels = await service(c);
  return c.json(successResponse(await labels.create(labelSchema.parse(await readJson(c)))), 201);
}

async function setApplied(c: Context<AppEnv>, applied: boolean) {
  const labels = await service(c);
  return c.json(successResponse(await labels.setApplied(c.req.param("labelId") ?? "", applied)));
}

export function applyLabel(c: Context<AppEnv>) {
  return setApplied(c, true);
}

export function detachLabel(c: Context<AppEnv>) {
  return setApplied(c, false);
}

import { readJson } from "../../lib/request";
import { createDatabase } from "@repo/database";
import type { Context } from "hono";
import type { AppEnv } from "../../config/env";
import { successResponse } from "../../lib/response";
import { requireUserId } from "../auth/auth.session";
import { createTemplateService } from "./template.service";
import { saveTemplateSchema, useTemplateSchema } from "./template.validation";

async function service(c: Context<AppEnv>) {
  const userId = await requireUserId(c);
  return createTemplateService(createDatabase(c.env.DB), userId);
}

export async function listTemplates(c: Context<AppEnv>) {
  return c.json(successResponse(await (await service(c)).list()));
}

export async function saveTemplate(c: Context<AppEnv>) {
  const templates = await service(c);
  const { projectId, name } = saveTemplateSchema.parse(await readJson(c));
  return c.json(successResponse(await templates.save(projectId, name)), 201);
}

export async function useTemplate(c: Context<AppEnv>) {
  const templates = await service(c);
  const { name } = useTemplateSchema.parse(await readJson(c));
  return c.json(successResponse(await templates.use(c.req.param("id") ?? "", name)), 201);
}

export async function deleteTemplate(c: Context<AppEnv>) {
  const templates = await service(c);
  return c.json(successResponse(await templates.remove(c.req.param("id") ?? "")));
}

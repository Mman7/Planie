import { readJson } from "../../lib/request";
import { createDatabase } from "@repo/database";
import type { Context } from "hono";
import type { AppEnv } from "../../config/env";
import { successResponse } from "../../lib/response";
import { requireUserId } from "../auth/auth.session";
import { createInboxService } from "./inbox.service";
import { reminderSchema } from "./inbox.validation";

async function service(c: Context<AppEnv>) {
  const userId = await requireUserId(c);
  return createInboxService(createDatabase(c.env.DB), userId);
}

export async function listInbox(c: Context<AppEnv>) {
  return c.json(successResponse(await (await service(c)).list()));
}

export async function listActivity(c: Context<AppEnv>) {
  return c.json(successResponse(await (await service(c)).activity()));
}

export async function markRead(c: Context<AppEnv>) {
  return c.json(successResponse(await (await service(c)).markRead(c.req.param("id") ?? "")));
}

export async function refreshInbox(c: Context<AppEnv>) {
  const inbox = await service(c);
  const options = reminderSchema.parse(await readJson(c));
  return c.json(successResponse(await inbox.refresh(options)));
}

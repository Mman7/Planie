import { readJson } from "../../lib/request";
import { createDatabase } from "@repo/database";
import type { Context } from "hono";
import type { AppEnv } from "../../config/env";
import { successResponse } from "../../lib/response";
import { requireUserId } from "../auth/auth.session";
import { createTimeEntryService } from "./time-entry.service";
import { timeEntrySchema } from "./time-entry.validation";

async function service(c: Context<AppEnv>) {
  return createTimeEntryService(createDatabase(c.env.DB), {
    userId: await requireUserId(c),
    projectId: c.req.param("projectId") ?? "",
    taskId: c.req.param("taskId") ?? "",
  });
}

export async function listTimeEntries(c: Context<AppEnv>) {
  return c.json(successResponse(await (await service(c)).list()));
}

export async function createTimeEntry(c: Context<AppEnv>) {
  const entries = await service(c);
  return c.json(
    successResponse(await entries.create(timeEntrySchema.parse(await readJson(c)))),
    201,
  );
}

export async function deleteTimeEntry(c: Context<AppEnv>) {
  const entries = await service(c);
  return c.json(successResponse(await entries.remove(c.req.param("entryId") ?? "")));
}

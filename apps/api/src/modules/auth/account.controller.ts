import { readJson } from "../../lib/request";
import { createDatabase } from "@repo/database";
import type { Context } from "hono";
import type { AppEnv } from "../../config/env";
import { successResponse } from "../../lib/response";
import { requireUserId } from "./auth.session";
import { createAccountService } from "./account.service";
import { deleteAccountSchema } from "./account.validation";

export async function deleteAccount(c: Context<AppEnv>) {
  const userId = await requireUserId(c);
  const { password } = deleteAccountSchema.parse(await readJson(c));
  const service = createAccountService(c.env, createDatabase(c.env.DB));
  return c.json(successResponse(await service.deleteAccount(userId, c.req.raw.headers, password)));
}

import type { Context } from "hono";
import type { AppEnv } from "../config/env";
import { AppError } from "./errors";

export async function readJson(c: Context<AppEnv>): Promise<unknown> {
  try {
    return await c.req.json<unknown>();
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    throw new AppError("INVALID_JSON", "The request body must be valid JSON.", 400);
  }
}

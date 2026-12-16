import type { Context, MiddlewareHandler } from "hono";
import type { z } from "zod";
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

export function validatedJson<T>(schema: z.ZodType<T>): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    c.set("validatedJson", schema.parse(await readJson(c)));
    await next();
  };
}

export function getValidatedJson<T>(c: Context<AppEnv>): T {
  return c.get("validatedJson") as T;
}

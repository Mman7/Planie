import { bodyLimit } from "hono/body-limit";
import type { MiddlewareHandler } from "hono";
import type { AppEnv, Bindings } from "../config/env";
import { AppError } from "../lib/errors";
import { errorResponse } from "../lib/response";

export function configuredOrigin(env: Pick<Bindings, "CORS_ORIGIN">) {
  return env.CORS_ORIGIN ?? "http://localhost:3000";
}

export const requireWriteOrigin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
    const origin = c.req.header("Origin");
    const requestOrigin = new URL(c.req.url).origin;
    const browserSite = c.req.header("Sec-Fetch-Site");
    if (
      origin
        ? origin !== configuredOrigin(c.env) && origin !== requestOrigin
        : browserSite === "cross-site" || browserSite === "same-site"
    ) {
      throw new AppError("ORIGIN_NOT_ALLOWED", "Request origin is not allowed", 403);
    }
  }
  await next();
};

export function limitRequestBody(maxSize: number) {
  return bodyLimit({
    maxSize,
    onError: (c) => c.json(errorResponse("REQUEST_TOO_LARGE", "Request body is too large"), 413),
  });
}

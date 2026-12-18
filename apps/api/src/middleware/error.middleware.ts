import type { ErrorHandler } from "hono";
import { AppError } from "../lib/errors";
import { errorResponse } from "../lib/response";
import type { Bindings, AppVariables } from "../config/env";
import { ZodError } from "zod";
import { HTTPException } from "hono/http-exception";

export const errorMiddleware: ErrorHandler<{
  Bindings: Bindings;
  Variables: AppVariables;
}> = (error, c) => {
  if (error instanceof AppError) {
    return c.json(errorResponse(error.code, error.message), error.status as 400);
  }

  if (error instanceof ZodError) {
    console.error("Request validation failed", error.issues);
    return c.json(errorResponse("VALIDATION_ERROR", "The request data is invalid"), 400);
  }

  if (error instanceof HTTPException && error.status < 500) {
    return c.json(errorResponse("REQUEST_REJECTED", "The request was rejected"), error.status);
  }

  console.error("Unhandled API error", { requestId: c.get("requestId"), method: c.req.method });
  return c.json(errorResponse("INTERNAL_SERVER_ERROR", "An unexpected error occurred"), 500);
};

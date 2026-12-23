import type { ErrorHandler } from "hono";
import { AppError } from "../lib/errors";
import { errorResponse } from "../lib/response";
import type { Bindings, AppVariables } from "../config/env";
import { ZodError } from "zod";
import { HTTPException } from "hono/http-exception";
import { TransformationError } from "../modules/ai/transformation-error";

export const errorMiddleware: ErrorHandler<{
  Bindings: Bindings;
  Variables: AppVariables;
}> = (error, c) => {
  if (error instanceof AppError) {
    if (error instanceof TransformationError) {
      return c.json(
        {
          success: false as const,
          error: {
            code: error.code,
            category: error.category,
            message: error.message,
            ...(error.operation ? { operation: error.operation } : {}),
            ...(error.targetId ? { targetId: error.targetId } : {}),
            recoverable: error.recoverable,
            retryAttempted: error.retryAttempted,
            ...(error.suggestedAction ? { suggestedAction: error.suggestedAction } : {}),
          },
        },
        error.status as 400,
      );
    }
    return c.json(errorResponse(error.code, error.message), error.status as 400);
  }

  if (error instanceof ZodError) {
    return c.json(errorResponse("VALIDATION_ERROR", "The request data is invalid"), 400);
  }

  if (error instanceof HTTPException && error.status < 500) {
    return c.json(errorResponse("REQUEST_REJECTED", "The request was rejected"), error.status);
  }

  return c.json(errorResponse("INTERNAL_SERVER_ERROR", "An unexpected error occurred"), 500);
};

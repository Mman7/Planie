import { AIProviderError } from "../ai/types/ai.types";
import {
  AppError,
  ConfigurationError,
  NotFoundError,
  ProviderRequestError,
  RateLimitError,
} from "../../lib/errors";

export function conversationNotFound() {
  return new NotFoundError("CONVERSATION_NOT_FOUND", "Conversation not found.");
}

export function projectNotFound() {
  return new NotFoundError("PROJECT_NOT_FOUND", "Project not found.");
}

export function assistantFailure(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }
  if (!(error instanceof AIProviderError)) {
    return new ProviderRequestError(
      "ASSISTANT_FAILED",
      "The Assistant could not complete your request. Try again.",
      503,
    );
  }
  switch (error.code) {
    case "CONFIGURATION":
      return new ConfigurationError(
        "AI_NOT_CONFIGURED",
        "The Assistant is unavailable until the AI provider is configured.",
      );
    case "RATE_LIMITED":
      return new RateLimitError();
    case "TIMEOUT":
      return new ProviderRequestError(
        "AI_PROVIDER_TIMEOUT",
        "The Assistant took too long to respond. Try again.",
        504,
      );
    case "INVALID_OUTPUT":
      return new ProviderRequestError(
        "AI_INVALID_OUTPUT",
        "The Assistant returned an invalid response. Try again.",
      );
    case "AUTHENTICATION":
    case "UNAVAILABLE":
      return new ProviderRequestError(
        "AI_SERVICE_UNAVAILABLE",
        "The Assistant is temporarily unavailable. Try again.",
        503,
      );
  }
}

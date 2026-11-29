import {
  ConfigurationError,
  ProviderAuthenticationError,
  ProviderRequestError,
  RateLimitError,
} from "../../../lib/errors";
import {
  GeminiProviderError,
  type GeminiProviderErrorCode,
} from "../providers/gemini/gemini.provider";
import type { GeminiProvider, TextGenerationInput, TextGenerationResult } from "../types/ai.types";

function mapProviderError(error: GeminiProviderErrorCode): never {
  if (error === "CONFIGURATION") {
    throw new ConfigurationError("AI_NOT_CONFIGURED", "The AI service is not configured");
  }
  if (error === "AUTHENTICATION") throw new ProviderAuthenticationError();
  if (error === "RATE_LIMITED") throw new RateLimitError();
  if (error === "TIMEOUT") {
    throw new ProviderRequestError("AI_PROVIDER_TIMEOUT", "The AI provider request timed out", 504);
  }
  if (error === "EMPTY_RESPONSE") {
    throw new ProviderRequestError("AI_EMPTY_RESPONSE", "The AI provider returned no text");
  }
  if (error === "MODEL_NOT_FOUND") {
    throw new ProviderRequestError(
      "AI_MODEL_UNAVAILABLE",
      "The configured AI model is unavailable",
    );
  }
  throw new ProviderRequestError("AI_SERVICE_UNAVAILABLE", "The AI service is unavailable", 503);
}

export function createAiPlaygroundService(provider: GeminiProvider) {
  return {
    async generate(input: TextGenerationInput): Promise<TextGenerationResult> {
      try {
        return await provider.generateText(input);
      } catch (error: unknown) {
        if (error instanceof GeminiProviderError) mapProviderError(error.code);
        throw error;
      }
    },
  };
}

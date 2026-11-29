import { describe, expect, it } from "vitest";
import {
  ConfigurationError,
  ProviderAuthenticationError,
  RateLimitError,
} from "../../../lib/errors";
import { GeminiProviderError } from "../providers/gemini/gemini.provider";
import { createAiPlaygroundService } from "../services/ai-playground.service";

describe("createAiPlaygroundService", () => {
  it("returns generated text from the provider", async () => {
    const service = createAiPlaygroundService({
      generateText: () => Promise.resolve({ text: "Generated", model: "gemini-2.5-flash" }),
    });

    await expect(service.generate({ prompt: "Hello" })).resolves.toEqual({
      text: "Generated",
      model: "gemini-2.5-flash",
    });
  });

  it.each([
    ["CONFIGURATION", ConfigurationError],
    ["AUTHENTICATION", ProviderAuthenticationError],
    ["RATE_LIMITED", RateLimitError],
  ] as const)("maps %s provider errors", async (code, errorType) => {
    const service = createAiPlaygroundService({
      generateText: () => Promise.reject(new GeminiProviderError(code, "internal detail")),
    });

    await expect(service.generate({ prompt: "Hello" })).rejects.toBeInstanceOf(errorType);
  });
});

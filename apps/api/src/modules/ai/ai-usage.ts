import type { AIProviderAttempt } from "./types/ai.types";

export function observeInference(
  userId: string,
  operation: "assistant" | "transform" | "playground",
) {
  return (attempt: AIProviderAttempt) => {
    console.info("AI provider attempt", { userId, operation, provider: "Gemini", ...attempt });
  };
}

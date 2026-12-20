import { createDatabase } from "@repo/database";
import type { Bindings } from "../../config/env";
import { createStructuredGeminiProvider } from "../ai/providers/gemini/gemini.provider";
import { observeInference } from "../ai/ai-usage";
import { loadProjectSnapshot } from "../planning/project-snapshot.repository";
import { createAssistantRepository } from "./assistant.repository";
import { createAssistantService } from "./assistant.service";

export function assistantFromEnv(env: Bindings, userId?: string) {
  const database = createDatabase(env.DB);
  return createAssistantService(
    createAssistantRepository(database),
    createStructuredGeminiProvider({
      apiKey: env.GEMINI_API_KEY,
      model: env.GEMINI_MODEL,
      debug: env.AI_DEBUG_ENABLED === "true",
      onAttempt: userId ? observeInference(userId, "assistant") : undefined,
    }),
    loadProjectSnapshot.bind(undefined, database),
  );
}

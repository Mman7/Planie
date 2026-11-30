import { createDatabase } from "@repo/database";
import type { Bindings } from "../../config/env";
import { createStructuredGeminiProvider } from "../ai/providers/gemini/gemini.provider";
import { loadProjectSnapshot } from "../planning/project-snapshot.repository";
import { createAssistantRepository } from "./assistant.repository";
import { createAssistantService } from "./assistant.service";

export function assistantFromEnv(env: Bindings) {
  const database = createDatabase(env.DB);
  return createAssistantService(
    createAssistantRepository(database),
    createStructuredGeminiProvider({ apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL }),
    loadProjectSnapshot.bind(undefined, database),
  );
}

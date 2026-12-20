import { readJson } from "../../../lib/request";
import type { Context } from "hono";
import type { AppEnv } from "../../../config/env";
import { successResponse } from "../../../lib/response";
import { requireUserId } from "../../auth/auth.session";
import { createGeminiProvider } from "../providers/gemini/gemini.provider";
import { createAiPlaygroundService } from "../services/ai-playground.service";
import { aiPlaygroundSchema } from "../schemas/ai-playground.schema";
import { requireInferenceBudget } from "../ai-inference-limit";
import { observeInference } from "../ai-usage";

export async function generatePlaygroundText(c: Context<AppEnv>) {
  const userId = await requireUserId(c);
  const input = aiPlaygroundSchema.parse(await readJson(c));
  await requireInferenceBudget(c, userId);
  const provider = createGeminiProvider({
    apiKey: c.env.GEMINI_API_KEY,
    model: c.env.GEMINI_MODEL,
    debug: c.env.AI_DEBUG_ENABLED === "true",
    onAttempt: observeInference(userId, "playground"),
  });
  const result = await createAiPlaygroundService(provider).generate(input);
  return c.json(successResponse(result));
}

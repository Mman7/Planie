import type { Context } from "hono";
import type { AppEnv } from "../../../config/env";
import { successResponse } from "../../../lib/response";
import { requireUserId } from "../../auth/auth.session";
import { createGeminiProvider } from "../providers/gemini/gemini.provider";
import { createAiPlaygroundService } from "../services/ai-playground.service";
import { aiPlaygroundSchema } from "../schemas/ai-playground.schema";

export async function generatePlaygroundText(c: Context<AppEnv>) {
  await requireUserId(c);
  const input = aiPlaygroundSchema.parse(await c.req.json());
  const provider = createGeminiProvider({
    apiKey: c.env.GEMINI_API_KEY,
    model: c.env.GEMINI_MODEL,
  });
  const result = await createAiPlaygroundService(provider).generate(input);
  return c.json(successResponse(result));
}

import { readJson } from "../../../lib/request";
import type { Context } from "hono";
import { createDatabase } from "@repo/database";
import type { AppEnv } from "../../../config/env";
import { NotFoundError } from "../../../lib/errors";
import { successResponse } from "../../../lib/response";
import { requireUserId } from "../../auth/auth.session";
import { confirmRequestSchema, transformRequestSchema } from "../schemas/project-ai.schema";
import { createProjectAiService } from "../services/project-ai.service";
import { createStructuredGeminiProvider } from "../providers/gemini/gemini.provider";
import { requireInferenceBudget } from "../ai-inference-limit";
import { observeInference } from "../ai-usage";

function service(c: Context<AppEnv>, userId?: string) {
  return createProjectAiService(
    createDatabase(c.env.DB),
    createStructuredGeminiProvider({
      apiKey: c.env.GEMINI_API_KEY,
      model: c.env.GEMINI_MODEL,
      debug: c.env.AI_DEBUG_ENABLED === "true",
      onAttempt: userId ? observeInference(userId, "transform") : undefined,
    }),
  );
}
function projectId(c: Context<AppEnv>) {
  const value = c.req.param("projectId");
  if (!value) throw new NotFoundError("PROJECT_NOT_FOUND", "Project not found");
  return value;
}

export async function generateProjectTransformation(c: Context<AppEnv>) {
  const ownerId = await requireUserId(c);
  const input = transformRequestSchema.parse(await readJson(c));
  await requireInferenceBudget(c, ownerId);
  const id = projectId(c);
  return c.json(
    successResponse(
      await service(c, ownerId).generate(ownerId, id, {
        instruction: input.instruction,
        includeDebug: c.env.AI_DEBUG_ENABLED === "true",
        recommendedPromptId: input.recommendedPromptId,
      }),
    ),
  );
}

export async function confirmProjectTransformation(c: Context<AppEnv>) {
  const ownerId = await requireUserId(c);
  const input = confirmRequestSchema.parse(await readJson(c));
  return c.json(
    successResponse(
      await service(c).confirm(ownerId, projectId(c), input.proposalId, input.acknowledgeDeletions),
    ),
  );
}

export async function rejectProjectTransformation(c: Context<AppEnv>) {
  const ownerId = await requireUserId(c);
  const input = confirmRequestSchema.parse(await readJson(c));
  return c.json(successResponse(await service(c).reject(ownerId, projectId(c), input.proposalId)));
}

import type { Context } from "hono";
import { createDatabase } from "@repo/database";
import type { AppEnv } from "../../../config/env";
import { NotFoundError } from "../../../lib/errors";
import { successResponse } from "../../../lib/response";
import { requireUserId } from "../../auth/auth.session";
import { confirmRequestSchema, transformRequestSchema } from "../schemas/project-ai.schema";
import { createProjectAiService } from "../services/project-ai.service";
import { createStructuredGeminiProvider } from "../providers/gemini/gemini.provider";

function service(c: Context<AppEnv>) {
  return createProjectAiService(
    createDatabase(c.env.DB),
    createStructuredGeminiProvider({ apiKey: c.env.GEMINI_API_KEY, model: c.env.GEMINI_MODEL }),
  );
}
function projectId(c: Context<AppEnv>) {
  const value = c.req.param("projectId");
  if (!value) throw new NotFoundError("PROJECT_NOT_FOUND", "Project not found");
  return value;
}

export async function generateProjectTransformation(c: Context<AppEnv>) {
  const ownerId = await requireUserId(c);
  const input = transformRequestSchema.parse(await c.req.json());
  return c.json(
    successResponse(
      await service(c).generate(
        ownerId,
        projectId(c),
        input.instruction,
        c.env.AI_DEBUG_ENABLED === "true",
      ),
    ),
  );
}

export async function confirmProjectTransformation(c: Context<AppEnv>) {
  const ownerId = await requireUserId(c);
  const input = confirmRequestSchema.parse(await c.req.json());
  return c.json(successResponse(await service(c).confirm(ownerId, projectId(c), input.proposalId)));
}

export async function rejectProjectTransformation(c: Context<AppEnv>) {
  const ownerId = await requireUserId(c);
  const input = confirmRequestSchema.parse(await c.req.json());
  return c.json(successResponse(await service(c).reject(ownerId, projectId(c), input.proposalId)));
}

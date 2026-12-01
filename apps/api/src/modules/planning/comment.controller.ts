import { readJson } from "../../lib/request";
import { createDatabase } from "@repo/database";
import type { Context } from "hono";
import type { AppEnv } from "../../config/env";
import { successResponse } from "../../lib/response";
import { requireUserId } from "../auth/auth.session";
import { createCommentService } from "./comment.service";
import { commentSchema } from "./comment.validation";

async function service(c: Context<AppEnv>) {
  return createCommentService(createDatabase(c.env.DB), {
    userId: await requireUserId(c),
    projectId: c.req.param("projectId") ?? "",
    taskId: c.req.param("taskId") ?? "",
  });
}

export async function listComments(c: Context<AppEnv>) {
  return c.json(successResponse(await (await service(c)).list()));
}

export async function createComment(c: Context<AppEnv>) {
  const comments = await service(c);
  const { content } = commentSchema.parse(await readJson(c));
  return c.json(successResponse(await comments.create(content)), 201);
}

export async function updateComment(c: Context<AppEnv>) {
  const comments = await service(c);
  const { content } = commentSchema.parse(await readJson(c));
  return c.json(successResponse(await comments.update(c.req.param("commentId") ?? "", content)));
}

export async function deleteComment(c: Context<AppEnv>) {
  return c.json(successResponse(await (await service(c)).remove(c.req.param("commentId") ?? "")));
}

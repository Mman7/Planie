import { Hono } from "hono";
import type { AppEnv } from "../../config/env";
import { createComment, deleteComment, listComments, updateComment } from "./comment.controller";

const COMMENTS = "/:projectId/tasks/:taskId/comments";
export const commentRoutes = new Hono<AppEnv>();
commentRoutes.get(COMMENTS, listComments);
commentRoutes.post(COMMENTS, createComment);
commentRoutes.patch(`${COMMENTS}/:commentId`, updateComment);
commentRoutes.delete(`${COMMENTS}/:commentId`, deleteComment);

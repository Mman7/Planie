import type { Database } from "@repo/database";
import { ConflictError, ForbiddenError, NotFoundError } from "../../lib/errors";
import { createCommentRepository, type CommentScope } from "./comment.repository";

export function createCommentService(db: Database, scope: CommentScope) {
  const repository = createCommentRepository(db, scope);
  async function ensureTask(write = false) {
    const task = await repository.task();
    if (!task) throw new NotFoundError("TASK_NOT_FOUND", "Task not found");
    if (write && task.role === "VIEWER") throw new ForbiddenError("Viewers have read-only access");
    if (write && !task.writable)
      throw new ConflictError("PROJECT_ARCHIVED", "Restore the project before editing comments");
  }

  async function ensureResult<T>(result: T | undefined): Promise<T> {
    if (result !== undefined) return result;
    await ensureTask(true);
    throw new NotFoundError("COMMENT_NOT_FOUND", "Comment not found");
  }

  return {
    async list() {
      await ensureTask();
      return repository.list();
    },
    async create(content: string) {
      return ensureResult(await repository.create(content));
    },
    async update(id: string, content: string) {
      return ensureResult(await repository.update(id, content));
    },
    async remove(id: string) {
      return ensureResult(await repository.remove(id));
    },
  };
}

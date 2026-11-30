import type { Database } from "@repo/database";
import { ConflictError, ForbiddenError, NotFoundError } from "../../lib/errors";
import { createLabelRepository, type LabelScope } from "./label.repository";
import type { LabelInput } from "./label.validation";

export function createLabelService(db: Database, scope: LabelScope, taskId: string) {
  const repository = createLabelRepository(db, scope);

  async function ensureTask(write = false) {
    const task = await repository.access(taskId);
    if (!task) throw new NotFoundError("TASK_NOT_FOUND", "Task not found");
    if (write && task.role === "VIEWER") throw new ForbiddenError("Viewers have read-only access");
    if (write && !task.editable)
      throw new ConflictError("PROJECT_ARCHIVED", "Restore the project before editing labels");
  }

  return {
    async list() {
      await ensureTask();
      return repository.list(taskId);
    },
    async create(input: LabelInput) {
      await ensureTask(true);
      const item = await repository.create(taskId, input);
      if (!item) throw new ConflictError("LABEL_NOT_CREATED", "Unable to create label");
      return item;
    },
    async setApplied(labelId: string, apply: boolean) {
      await ensureTask(true);
      if (!(await repository.hasLabel(labelId)))
        throw new NotFoundError("LABEL_NOT_FOUND", "Label not found");
      if (apply) await repository.apply(taskId, labelId);
      else await repository.detach(taskId, labelId);
      return repository.list(taskId);
    },
  };
}

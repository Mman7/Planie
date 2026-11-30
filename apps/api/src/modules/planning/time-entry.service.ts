import type { Database } from "@repo/database";
import { ConflictError, ForbiddenError, NotFoundError } from "../../lib/errors";
import { createTimeEntryRepository, type TimeEntryScope } from "./time-entry.repository";
import type { TimeEntryInput } from "./time-entry.validation";

export function createTimeEntryService(db: Database, scope: TimeEntryScope) {
  const repository = createTimeEntryRepository(db, scope);
  async function ensureTask(write = false) {
    const task = await repository.task();
    if (!task) throw new NotFoundError("TASK_NOT_FOUND", "Task not found");
    if (write && task.role === "VIEWER") throw new ForbiddenError("Viewers have read-only access");
    if (write && !task.writable)
      throw new ConflictError(
        "PROJECT_ARCHIVED",
        "Restore the project before editing time entries",
      );
    return task;
  }

  return {
    async list() {
      const task = await ensureTask();
      const entries = await repository.list();
      return {
        entries,
        totalMinutes: entries.reduce((total, row) => total + row.minutes, task.actualMinutes ?? 0),
      };
    },
    async create(input: TimeEntryInput) {
      const entry = await repository.create(input);
      if (entry) return entry;
      await ensureTask(true);
      throw new ConflictError("TIME_ENTRY_NOT_CREATED", "Unable to record time");
    },
    async remove(id: string) {
      const entry = await repository.remove(id);
      if (entry) return entry;
      await ensureTask(true);
      throw new NotFoundError("TIME_ENTRY_NOT_FOUND", "Time entry not found");
    },
  };
}

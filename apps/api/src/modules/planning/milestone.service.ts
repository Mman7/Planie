import type { Database } from "@repo/database";
import { ConflictError, ForbiddenError, NotFoundError } from "../../lib/errors";
import { createMilestoneRepository, type MilestoneScope } from "./milestone.repository";
import type { CreateMilestoneInput, UpdateMilestoneInput } from "./milestone.validation";

export function createMilestoneService(db: Database, scope: MilestoneScope) {
  const repository = createMilestoneRepository(db, scope);
  async function ensureProject(write = false) {
    const project = await repository.project();
    if (!project) throw new NotFoundError("PROJECT_NOT_FOUND", "Project not found");
    if (write && project.role === "VIEWER")
      throw new ForbiddenError("Viewers have read-only access");
    if (write && !project.writable)
      throw new ConflictError("PROJECT_ARCHIVED", "Restore this project before editing milestones");
  }

  async function ensureResult<T>(result: T | undefined): Promise<T> {
    if (result !== undefined) return result;
    await ensureProject(true);
    throw new NotFoundError("MILESTONE_NOT_FOUND", "Milestone not found");
  }

  return {
    async list() {
      await ensureProject();
      return repository.list();
    },
    async create(input: CreateMilestoneInput) {
      return ensureResult(await repository.create(input));
    },
    async update(id: string, input: UpdateMilestoneInput) {
      return ensureResult(await repository.update(id, input));
    },
    async remove(id: string) {
      return ensureResult(await repository.remove(id));
    },
  };
}

import type { Database } from "@repo/database";
import { isProjectArchived, ProjectStatus } from "@repo/shared";
import { ConflictError, ForbiddenError, NotFoundError } from "../../lib/errors";
import { createProjectRepository } from "./project.repository";
import type {
  CreateProjectInput,
  ProjectListQuery,
  UpdateProjectInput,
} from "./project.validation";

const PROJECT_NOT_FOUND = "Project not found";

function archivedProject() {
  return new ConflictError("PROJECT_ARCHIVED", "Restore the project before editing it");
}

function projectUpdate(currentStatus: string, input: UpdateProjectInput) {
  if (!isProjectArchived(currentStatus)) return input;
  if (!input.status || input.status === ProjectStatus.Archived || Object.keys(input).length !== 1)
    throw archivedProject();
  return { status: input.status };
}

function validateDateRange(startDate?: string, dueDate?: string) {
  if (startDate && dueDate && startDate > dueDate) {
    throw new ConflictError("INVALID_DATE_RANGE", "Start date must be before due date");
  }
}

export function createProjectService(database: Database) {
  const repository = createProjectRepository(database);
  const findProject = async (ownerId: string, projectId: string) => {
    const project = await repository.findById(ownerId, projectId);
    if (!project) throw new NotFoundError("PROJECT_NOT_FOUND", PROJECT_NOT_FOUND);
    return project;
  };

  return {
    async create(ownerId: string, input: CreateProjectInput) {
      if (input.status === ProjectStatus.Archived) throw archivedProject();
      validateDateRange(input.startDate, input.dueDate);
      return repository.create(ownerId, input);
    },
    list(ownerId: string, query: ProjectListQuery) {
      return repository.list(ownerId, query);
    },
    findById: findProject,
    async update(ownerId: string, projectId: string, input: UpdateProjectInput) {
      const current = await findProject(ownerId, projectId);
      if (current.accessRole !== "OWNER")
        throw new ForbiddenError("Only the owner can edit project settings");
      const validated = projectUpdate(current.status, input);
      validateDateRange(
        input.startDate ?? current.startDate ?? undefined,
        input.dueDate ?? current.dueDate ?? undefined,
      );
      const project = await repository.update(ownerId, projectId, validated, current.status);
      if (!project)
        throw new ConflictError("PROJECT_STATUS_CHANGED", "Reload the project and try again");
      return project;
    },
    async delete(ownerId: string, projectId: string) {
      const current = await findProject(ownerId, projectId);
      if (current.accessRole !== "OWNER")
        throw new ForbiddenError("Only the owner can delete the project");
      if (isProjectArchived(current.status)) throw archivedProject();
      const deleted = await repository.delete(ownerId, projectId);
      if (!deleted) throw new NotFoundError("PROJECT_NOT_FOUND", PROJECT_NOT_FOUND);
      return deleted;
    },
  };
}

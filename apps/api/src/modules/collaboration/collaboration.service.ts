import type { Database } from "@repo/database";
import { isProjectArchived, type ProjectMemberRole } from "@repo/shared";
import { ConflictError, ForbiddenError, NotFoundError } from "../../lib/errors";
import { createCollaborationRepository, type CollaborationScope } from "./collaboration.repository";
import { createInvitationRepository } from "./invitation.repository";

export function createCollaborationService(db: Database, scope: CollaborationScope) {
  const repository = createCollaborationRepository(db, scope);
  const invitations = createInvitationRepository(db);
  async function owner(allowArchived = false) {
    const project = await repository.access();
    if (!project) throw new NotFoundError("PROJECT_NOT_FOUND", "Project not found");
    if (project.role !== "OWNER")
      throw new ForbiddenError("Only the owner can manage project access");
    if (!allowArchived && isProjectArchived(project.status))
      throw new ConflictError("PROJECT_ARCHIVED", "Restore the project before managing members");
  }

  function ensureMember<T>(item: T | undefined) {
    if (item === undefined) throw new NotFoundError("MEMBER_NOT_FOUND", "Project member not found");
    return item;
  }

  return {
    async list() {
      if (!(await repository.access()))
        throw new NotFoundError("PROJECT_NOT_FOUND", "Project not found");
      return repository.list();
    },
    async invite(role: ProjectMemberRole) {
      await owner();
      const token = crypto.randomUUID();
      const row = await invitations.create(scope.projectId, scope.actorId, token, role);
      if (!row) throw new ConflictError("INVITATION_NOT_CREATED", "Unable to create invitation");
      return { token, expiresAt: row.expiresAt };
    },
    async revoke(token: string) {
      await owner(true);
      if (!(await invitations.revoke(scope.projectId, scope.actorId, token)))
        throw new NotFoundError("INVITATION_NOT_FOUND", "Unused invitation not found");
      return { revoked: true };
    },
    async update(memberId: string, role: ProjectMemberRole) {
      await owner();
      return ensureMember(await repository.update(memberId, role));
    },
    async remove(memberId: string) {
      await owner();
      return ensureMember(await repository.remove(memberId));
    },
    async transfer(memberId: string) {
      await owner(true);
      if (memberId === scope.actorId)
        throw new ConflictError("INVALID_OWNER", "Choose another member");
      return ensureMember(await repository.transfer(memberId));
    },
  };
}

export async function acceptProjectInvitation(db: Database, userId: string, token: string) {
  const result = await createInvitationRepository(db).accept(token, userId);
  if (!result)
    throw new ConflictError(
      "INVITATION_UNAVAILABLE",
      "Invitation expired, already used, or no longer available",
    );
  return result;
}

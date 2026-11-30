import {
  projectInvitations,
  projectMembers,
  projects,
  tasks,
  user,
  type Database,
} from "@repo/database";
import { ProjectStatus, type ProjectMemberRole } from "@repo/shared";
import { and, asc, eq, exists, ne, sql } from "drizzle-orm";
import { canAccessProject, projectRole } from "../projects/project-access.repository";

export interface CollaborationScope {
  projectId: string;
  actorId: string;
}

export function createCollaborationRepository(
  db: Database,
  { projectId, actorId }: CollaborationScope,
) {
  const project = eq(projects.id, projectId);
  const owned = and(project, eq(projects.ownerId, actorId));
  const writable = and(owned, ne(projects.status, ProjectStatus.Archived));
  const canManage = exists(db.select({ id: projects.id }).from(projects).where(writable));
  const member = (id: string) =>
    and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, id));

  return {
    async access() {
      const [row] = await db
        .select({ role: projectRole(db, actorId), status: projects.status })
        .from(projects)
        .where(and(project, canAccessProject(db, actorId)));
      return row;
    },
    async list() {
      const [[owner], members] = await db.batch([
        db
          .select({ id: user.id, name: user.name })
          .from(projects)
          .innerJoin(user, eq(user.id, projects.ownerId))
          .where(and(project, canAccessProject(db, actorId))),
        db
          .select({ id: user.id, name: user.name, role: projectMembers.role })
          .from(projectMembers)
          .innerJoin(user, eq(user.id, projectMembers.userId))
          .innerJoin(projects, eq(projects.id, projectMembers.projectId))
          .where(and(project, ne(projects.ownerId, user.id), canAccessProject(db, actorId)))
          .orderBy(asc(user.name)),
      ]);
      return owner ? [{ ...owner, role: "OWNER" as const }, ...members] : [];
    },
    async update(memberId: string, role: ProjectMemberRole) {
      const [item] = await db
        .update(projectMembers)
        .set({ role })
        .where(and(member(memberId), canManage, ne(projectMembers.userId, actorId)))
        .returning({ id: projectMembers.userId, role: projectMembers.role });
      return item;
    },
    async remove(memberId: string) {
      if (memberId === actorId) return undefined;
      const membership = exists(
        db.select({ id: projectMembers.userId }).from(projectMembers).where(member(memberId)),
      );
      const [, [item]] = await db.batch([
        db
          .update(tasks)
          .set({ assigneeId: null, updatedAt: new Date() })
          .where(
            and(
              eq(tasks.projectId, projectId),
              eq(tasks.assigneeId, memberId),
              canManage,
              membership,
            ),
          ),
        db
          .delete(projectMembers)
          .where(and(member(memberId), canManage))
          .returning({ id: projectMembers.userId }),
      ]);
      return item;
    },
    transfer(memberId: string) {
      return transferProject(db, { projectId, actorId }, memberId);
    },
  };
}

async function transferProject(db: Database, scope: CollaborationScope, targetId: string) {
  const { projectId, actorId } = scope;
  const targetMember = exists(
    db
      .select({ id: projectMembers.userId })
      .from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, targetId))),
  );
  const allowed = and(eq(projects.id, projectId), eq(projects.ownerId, actorId), targetMember);
  const now = new Date();
  const [, [result]] = await db.batch([
    db
      .insert(projectMembers)
      .select(
        db
          .select({
            projectId: projects.id,
            userId: projects.ownerId,
            role: sql<ProjectMemberRole>`'EDITOR'`.as("role"),
            joinedAt: sql<Date>`${now.getTime()}`.as("joined_at"),
          })
          .from(projects)
          .where(allowed),
      )
      .onConflictDoUpdate({
        target: [projectMembers.projectId, projectMembers.userId],
        set: { role: "EDITOR" },
      }),
    db
      .update(projects)
      .set({ ownerId: targetId, updatedAt: now })
      .where(allowed)
      .returning({ id: projects.id }),
    db.delete(projectInvitations).where(
      and(
        eq(projectInvitations.projectId, projectId),
        exists(
          db
            .select({ id: projects.id })
            .from(projects)
            .where(
              and(
                eq(projects.id, projectId),
                eq(projects.ownerId, targetId),
                eq(projects.updatedAt, now),
              ),
            ),
        ),
      ),
    ),
  ]);
  return result;
}

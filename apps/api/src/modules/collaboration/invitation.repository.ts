import { projectInvitations, projectMembers, projects, type Database } from "@repo/database";
import { ProjectStatus, type ProjectMemberRole } from "@repo/shared";
import { and, eq, exists, gt, isNull, ne, notExists, sql } from "drizzle-orm";

const INVITATION_TTL = 7 * 24 * 60 * 60 * 1000;

export function createInvitationRepository(db: Database) {
  return {
    async create(projectId: string, ownerId: string, token: string, role: ProjectMemberRole) {
      const now = Date.now();
      const [invitation] = await db
        .insert(projectInvitations)
        .select(
          db
            .select({
              token: sql<string>`${token}`.as("token"),
              projectId: projects.id,
              role: sql<ProjectMemberRole>`${role}`.as("role"),
              expiresAt: sql<Date>`${now + INVITATION_TTL}`.as("expires_at"),
              usedAt: sql<null>`null`.as("used_at"),
              usedBy: sql<null>`null`.as("used_by"),
              createdAt: sql<Date>`${now}`.as("created_at"),
            })
            .from(projects)
            .where(
              and(
                eq(projects.id, projectId),
                eq(projects.ownerId, ownerId),
                ne(projects.status, ProjectStatus.Archived),
              ),
            ),
        )
        .returning({ expiresAt: projectInvitations.expiresAt });
      return invitation;
    },
    accept(token: string, userId: string) {
      return acceptInvitation(db, token, userId);
    },
    async revoke(projectId: string, ownerId: string, token: string) {
      const owned = exists(
        db
          .select({ id: projects.id })
          .from(projects)
          .where(and(eq(projects.id, projectId), eq(projects.ownerId, ownerId))),
      );
      const [item] = await db
        .delete(projectInvitations)
        .where(
          and(
            eq(projectInvitations.projectId, projectId),
            eq(projectInvitations.token, token),
            isNull(projectInvitations.usedAt),
            owned,
          ),
        )
        .returning({ revoked: projectInvitations.token });
      return Boolean(item);
    },
  };
}

async function acceptInvitation(db: Database, token: string, userId: string) {
  const now = new Date();
  const scoped = eq(projectInvitations.token, token);
  const active = db
    .select({ id: projects.id })
    .from(projects)
    .where(
      and(
        eq(projects.id, projectInvitations.projectId),
        ne(projects.ownerId, userId),
        ne(projects.status, ProjectStatus.Archived),
      ),
    );
  const alreadyMember = db
    .select({ id: projectMembers.userId })
    .from(projectMembers)
    .where(
      and(
        eq(projectMembers.projectId, projectInvitations.projectId),
        eq(projectMembers.userId, userId),
      ),
    );
  const [[result]] = await db.batch([
    db
      .update(projectInvitations)
      .set({ usedAt: now, usedBy: userId })
      .where(
        and(
          scoped,
          gt(projectInvitations.expiresAt, now),
          isNull(projectInvitations.usedAt),
          exists(active),
          notExists(alreadyMember),
        ),
      )
      .returning({ projectId: projectInvitations.projectId }),
    db
      .insert(projectMembers)
      .select(
        db
          .select({
            projectId: projectInvitations.projectId,
            userId: sql<string>`${userId}`.as("user_id"),
            role: projectInvitations.role,
            joinedAt: sql<Date>`${now.getTime()}`.as("joined_at"),
          })
          .from(projectInvitations)
          .where(
            and(
              scoped,
              eq(projectInvitations.usedBy, userId),
              eq(projectInvitations.usedAt, now),
              exists(active),
            ),
          ),
      )
      .onConflictDoNothing(),
  ]);
  return result;
}

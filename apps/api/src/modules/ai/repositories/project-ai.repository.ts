import { and, eq, lt } from "drizzle-orm";
import { projectAiProposals, projectAiConfirmationGuards, type Database } from "@repo/database";
import { projectReplacementStatements } from "../../planning/project-snapshot.repository";
import type { TransformedProject } from "../schemas/project-ai.schema";

interface ApplyInput {
  proposalId: string;
  projectId: string;
  ownerId: string;
  projectRevision: number;
  proposal: TransformedProject;
  taskIds: Map<string, string>;
  phaseIds: Map<string, string>;
}

async function applyProposal(database: Database, input: ApplyInput): Promise<void> {
  const { proposalId, projectId, ownerId, projectRevision, proposal, taskIds, phaseIds } = input;
  // Check the guard, apply the replacement, and consume the proposal in one atomic batch.
  await database.batch([
    database
      .insert(projectAiConfirmationGuards)
      .values({ proposalId, projectId, ownerId, projectRevision }),
    ...projectReplacementStatements(database, {
      projectId,
      replacement: proposal,
      taskIds,
      phaseIds,
    }),
    database.delete(projectAiProposals).where(eq(projectAiProposals.id, proposalId)),
  ]);
}

export function createProjectAiRepository(database: Database) {
  return {
    async saveProposal(input: {
      id: string;
      ownerId: string;
      projectId: string;
      originalSnapshot: string;
      projectRevision?: number;
      proposal: TransformedProject;
      expiresAt: number;
    }) {
      await database.delete(projectAiProposals).where(lt(projectAiProposals.expiresAt, Date.now()));
      await database.insert(projectAiProposals).values({
        ...input,
        proposal: JSON.stringify(input.proposal),
        createdAt: new Date(),
      });
    },
    async findProposal(ownerId: string, projectId: string, proposalId: string) {
      const [proposal] = await database
        .select()
        .from(projectAiProposals)
        .where(
          and(
            eq(projectAiProposals.id, proposalId),
            eq(projectAiProposals.ownerId, ownerId),
            eq(projectAiProposals.projectId, projectId),
          ),
        )
        .limit(1);
      return proposal;
    },
    async rejectProposal(ownerId: string, projectId: string, proposalId: string) {
      const [rejected] = await database
        .delete(projectAiProposals)
        .where(
          and(
            eq(projectAiProposals.id, proposalId),
            eq(projectAiProposals.ownerId, ownerId),
            eq(projectAiProposals.projectId, projectId),
          ),
        )
        .returning({ id: projectAiProposals.id });
      return Boolean(rejected);
    },
    apply: (input: ApplyInput) => applyProposal(database, input),
  };
}

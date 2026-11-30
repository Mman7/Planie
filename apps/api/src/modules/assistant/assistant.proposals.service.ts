import { AppError, ConflictError, NotFoundError } from "../../lib/errors";
import type {
  AssistantMessage,
  AssistantRepository,
  ConversationKey,
} from "./assistant.repository";
import { buildProjectDelta, previewChanges } from "./assistant.actions";
import {
  proposalSchema,
  type Decision,
  type ProposalInput,
  type WorkingTime,
} from "./assistant.actions.validation";
import type { ProjectLoader, ProjectRecord } from "./assistant.context";
import { conversationNotFound, projectNotFound } from "./assistant.errors";

const TTL_MS = 15 * 60_000;
const STATE_CONFLICT = "PROPOSAL_RESOLVED";
const STALE_MESSAGE = "The project changed. Ask the Assistant for a fresh proposal.";

function expiredProposal() {
  return new ConflictError(
    "PROPOSAL_EXPIRED",
    "This proposal expired. Ask the Assistant for a fresh proposal.",
  );
}

export function prepareProposal(
  record: ProjectRecord,
  input: ProposalInput,
  workingTime?: WorkingTime,
) {
  return {
    projectId: record.project.id,
    revision: record.project.assistantRevision,
    expiresAt: Date.now() + TTL_MS,
    input,
    workingTime,
    changes: previewChanges(buildProjectDelta(record, input, workingTime), record),
  };
}

function decisionMessage(
  proposal: AssistantMessage,
  projectId: string,
  decision: Decision,
): AssistantMessage {
  return {
    id: "decision:" + proposal.id,
    conversationId: proposal.conversationId,
    requestId: proposal.requestId,
    role: "TOOL",
    messageType: "TOOL_RESULT",
    content:
      decision.decision === "confirm" ? "Project changes applied." : "Project changes rejected.",
    metadata: { projectId, proposalId: proposal.id, decision: decision.decision },
    createdAt: new Date(),
  };
}

function recordedDecision(message: AssistantMessage, decision: Decision) {
  if (
    typeof message.metadata === "object" &&
    message.metadata &&
    "decision" in message.metadata &&
    message.metadata.decision === decision.decision
  ) {
    return message;
  }
  throw new ConflictError(STATE_CONFLICT, "This proposal has already been resolved.");
}

interface ProposalKey extends ConversationKey {
  proposalId: string;
}

export function createProposalService(repository: AssistantRepository, loadProject: ProjectLoader) {
  async function loadProposal(key: ProposalKey) {
    const conversation = await repository.get(key);
    if (!conversation) {
      throw conversationNotFound();
    }
    const message = await repository.message(key, key.proposalId);
    const parsed = proposalSchema.safeParse(message?.metadata);
    if (message?.messageType !== "ACTION_PROPOSAL" || !parsed.success) {
      throw new NotFoundError("PROPOSAL_NOT_FOUND", "Proposal not found.");
    }
    return { conversation, message, proposal: parsed.data };
  }

  async function loadDelta(
    key: ProposalKey,
    decision: Decision,
    { conversation, proposal }: Awaited<ReturnType<typeof loadProposal>>,
  ) {
    if (decision.decision === "reject") {
      return undefined;
    }
    if (proposal.expiresAt <= Date.now()) {
      throw expiredProposal();
    }
    if (conversation.projectId !== proposal.projectId) {
      throw new ConflictError("STALE_PROPOSAL", STALE_MESSAGE);
    }
    const record = await loadProject(key.userId, proposal.projectId);
    if (!record) {
      throw projectNotFound();
    }
    if (record.project.assistantRevision !== proposal.revision) {
      throw new ConflictError("STALE_PROPOSAL", STALE_MESSAGE);
    }
    const delta = buildProjectDelta(record, proposal.input, proposal.workingTime);
    if (!decision.acknowledgeDeletion && delta.tasks.some(({ after }) => !after)) {
      throw new AppError(
        "DELETION_CONFIRMATION_REQUIRED",
        "Acknowledge the permanent task deletion to continue.",
        400,
      );
    }
    return delta;
  }

  return async (key: ProposalKey, decision: Decision) => {
    const loaded = await loadProposal(key);
    const receipt = decisionMessage(loaded.message, loaded.proposal.projectId, decision);
    const existing = await repository.message(key, receipt.id);
    if (existing) {
      return recordedDecision(existing, decision);
    }
    try {
      const delta = await loadDelta(key, decision, loaded);
      await repository.decide(receipt, delta);
      return receipt;
    } catch (error) {
      const concurrent = await repository.message(key, receipt.id);
      if (concurrent) {
        return recordedDecision(concurrent, decision);
      }
      const reason = String(error instanceof Error ? (error.cause ?? error) : error);
      if (reason.includes("assistant_expired_proposal")) {
        throw expiredProposal();
      }
      if (reason.includes("assistant_stale_proposal")) {
        throw new ConflictError("STALE_PROPOSAL", STALE_MESSAGE);
      }
      throw error;
    }
  };
}

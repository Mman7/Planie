import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  confirmProjectTransformation,
  rejectProjectTransformation,
  type ProjectTransformationResponse,
} from "@/lib/api";
import { ProposalPreview } from "../project/project-transformation-dialog";
import { PageHeader } from "../view-common";

interface InitialPlanReviewProps {
  projectId: string;
  proposal: ProjectTransformationResponse;
  onApplied: () => Promise<void>;
  onRejected: () => void;
}

export function InitialPlanReview({
  projectId,
  proposal,
  onApplied,
  onRejected,
}: InitialPlanReviewProps) {
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [applied, setApplied] = useState(false);
  const [error, setError] = useState("");
  const [destructiveAcknowledged, setDestructiveAcknowledged] = useState(false);
  async function decide(apply: boolean) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      if (apply) {
        if (!applied) {
          await confirmProjectTransformation(
            projectId,
            proposal.proposalId,
            destructiveAcknowledged,
          );
          setApplied(true);
        }
        await onApplied();
      } else {
        await rejectProjectTransformation(projectId, proposal.proposalId);
        onRejected();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to resolve the plan");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  return (
    <div>
      <PageHeader
        title="Review the AI plan"
        description="Check the proposed milestones and tasks before applying them."
      />
      <div className="space-y-4 rounded-lg border bg-white p-4">
        <ProposalPreview
          proposal={proposal}
          destructiveAcknowledged={destructiveAcknowledged}
          onDestructiveAcknowledgedChange={setDestructiveAcknowledged}
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={busy || (proposal.changes.removed.length > 0 && !destructiveAcknowledged)}
            onClick={() => {
              void decide(true);
            }}
          >
            {applied ? "Open project" : "Apply plan"}
          </Button>
          <Button
            variant="outline"
            disabled={busy || applied}
            onClick={() => {
              void decide(false);
            }}
          >
            Reject plan
          </Button>
        </div>
      </div>
    </div>
  );
}

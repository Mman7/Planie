"use client";

import { useState } from "react";
import { LoaderCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  confirmProjectTransformation,
  generateProjectTransformation,
  rejectProjectTransformation,
  type ProjectTransformationResponse,
} from "@/lib/api";

export function ProjectTransformationDialog({
  projectId,
  onComplete,
}: {
  projectId: string;
  onComplete: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [quickPrompt, setQuickPrompt] = useState("");
  const [proposal, setProposal] = useState<ProjectTransformationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [rawResponseOpen, setRawResponseOpen] = useState(false);

  const generate = async () => {
    setLoading(true);
    setError("");
    try {
      setProposal(await generateProjectTransformation(projectId, instruction));
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "Unable to generate a proposal");
    } finally {
      setLoading(false);
    }
  };
  const reject = async () => {
    if (!proposal) return;
    setLoading(true);
    setError("");
    try {
      await rejectProjectTransformation(projectId, proposal.proposalId);
      setProposal(null);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "Unable to reject this proposal");
    } finally {
      setLoading(false);
    }
  };
  const confirm = async () => {
    if (!proposal) return;
    setLoading(true);
    setError("");
    try {
      await confirmProjectTransformation(projectId, proposal.proposalId);
      await onComplete();
      setProposal(null);
      setInstruction("");
      setQuickPrompt("");
      setOpen(false);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "Unable to apply this proposal");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button
        variant="outline"
        onClick={() => {
          setOpen(true);
        }}
      >
        <Sparkles /> Transform with AI
      </Button>
      <DialogContent className="max-h-[calc(100dvh-1rem)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Transform this project</DialogTitle>
          <DialogDescription>
            Describe the changes. You will review the proposal before anything is saved.
          </DialogDescription>
        </DialogHeader>
        {proposal ? (
          <ProposalPreview proposal={proposal} />
        ) : (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <span className="block text-sm font-medium">Quick prompt</span>
              <Select
                value={quickPrompt}
                onValueChange={(value) => {
                  setQuickPrompt(value ?? "");
                  const prompt = RECOMMENDED_PROMPTS.find((item) => item.id === value);
                  if (prompt) setInstruction(prompt.instruction);
                }}
              >
                <SelectTrigger className="w-full" aria-label="Recommended quick prompt">
                  <SelectValue placeholder="Choose a recommendation" />
                </SelectTrigger>
                <SelectContent>
                  {RECOMMENDED_PROMPTS.map((prompt) => (
                    <SelectItem key={prompt.id} value={prompt.id}>
                      {prompt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Choosing a prompt fills the instruction below, which you can edit.
              </p>
            </div>
            <Textarea
              value={instruction}
              onChange={(event) => {
                setQuickPrompt("");
                setInstruction(event.target.value);
              }}
              placeholder="Add a database design phase and testing tasks…"
              rows={5}
              maxLength={5000}
              className="max-h-[40dvh] resize-none overflow-y-auto"
            />
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <TransformationActions
          hasProposal={Boolean(proposal)}
          canGenerate={instruction.trim().length > 0}
          loading={loading}
          onGenerate={generate}
          onReject={reject}
          onConfirm={confirm}
          onViewRawResponse={() => {
            setRawResponseOpen(true);
          }}
        />
      </DialogContent>
      {proposal && (
        <RawResponseDialog
          proposal={proposal}
          open={rawResponseOpen}
          onOpenChange={setRawResponseOpen}
        />
      )}
    </Dialog>
  );
}

const RECOMMENDED_PROMPTS = [
  {
    id: "organize-phases",
    label: "Split into clear project phases",
    instruction:
      "Split this project into a small number of reasonable, logically ordered phases. Keep existing tasks where possible, assign them to the best-fitting phase, and add only tasks needed to make the phases coherent.",
  },
  {
    id: "fill-gaps",
    label: "Add missing tasks",
    instruction:
      "Review this project and add the important missing tasks needed to complete it. Place each task in the most appropriate existing phase, creating a phase only if necessary.",
  },
  {
    id: "break-down-tasks",
    label: "Break down large tasks",
    instruction:
      "Identify tasks that are too broad and break them into smaller, actionable tasks while preserving the project's overall structure.",
  },
  {
    id: "improve-sequence",
    label: "Improve task sequencing",
    instruction:
      "Review the order of the project's phases and tasks, then arrange them into a practical sequence that reflects their dependencies.",
  },
];

function TransformationActions({
  hasProposal,
  canGenerate,
  loading,
  onGenerate,
  onReject,
  onConfirm,
  onViewRawResponse,
}: {
  hasProposal: boolean;
  canGenerate: boolean;
  loading: boolean;
  onGenerate: () => Promise<void>;
  onReject: () => Promise<void>;
  onConfirm: () => Promise<void>;
  onViewRawResponse: () => void;
}) {
  return (
    <DialogFooter>
      {hasProposal ? (
        <>
          <Button variant="ghost" onClick={onViewRawResponse}>
            View raw response
          </Button>
          <Button
            variant="outline"
            disabled={loading}
            onClick={() => {
              void onReject();
            }}
          >
            Reject
          </Button>
          <Button
            disabled={loading}
            onClick={() => {
              void onConfirm();
            }}
          >
            {loading && <LoaderCircle className="animate-spin" />} Confirm changes
          </Button>
        </>
      ) : (
        <Button
          disabled={loading || !canGenerate}
          onClick={() => {
            void onGenerate();
          }}
        >
          {loading && <LoaderCircle className="animate-spin" />} Generate preview
        </Button>
      )}
    </DialogFooter>
  );
}

function RawResponseDialog({
  proposal,
  open,
  onOpenChange,
}: {
  proposal: ProjectTransformationResponse;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-1rem)] grid-rows-[auto_minmax(0,1fr)] overflow-hidden sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Raw response data</DialogTitle>
          <DialogDescription>The complete response returned for this proposal.</DialogDescription>
        </DialogHeader>
        <pre className="min-h-0 max-h-[calc(100dvh-8rem)] overflow-auto rounded-md bg-muted/50 p-4 text-xs whitespace-pre-wrap">
          {JSON.stringify(proposal, null, 2)}
        </pre>
      </DialogContent>
    </Dialog>
  );
}

function ProposalPreview({ proposal }: { proposal: ProjectTransformationResponse }) {
  const phases = proposal.proposedProject.project.phases;
  const added = proposal.changes.added.map((item, index) => ({
    id: `${item.type}-${String(index)}`,
    label: `${item.type === "phase" ? "Phase" : "Task"}: ${item.name ?? item.title ?? "Untitled"}`,
  }));
  const updated = proposal.changes.updated.map((item) => ({
    id: item.id,
    label: `${item.title}: ${item.fields.map((field) => formatChangedField(item.id, field, proposal, phases)).join(", ")}`,
  }));
  return (
    <div className="min-h-0 space-y-4 overflow-y-auto text-sm">
      <p className="text-muted-foreground">
        This proposal expires {new Date(proposal.expiresAt).toLocaleTimeString()}.
      </p>
      <ChangeList title="Added" items={added} empty="No additions" />
      <ChangeList title="Updated" items={updated} empty="No updates" />
      <ChangeList
        title="Field changes"
        items={proposal.fieldChanges.map((change, index) => ({
          id: `${change.type}-${change.entityId ?? String(index)}-${change.field}`,
          label: `${change.entityName}: ${formatFieldName(change.field)} (${formatFieldValue(change.field, change.before, phases)} -> ${formatFieldValue(change.field, change.after, phases)})`,
        }))}
        empty="No field changes"
      />
      {proposal.changes.removed.length > 0 && (
        <p className="text-red-600">Removed items: {proposal.changes.removed.join(", ")}</p>
      )}
      <p className="text-muted-foreground">
        {proposal.proposedProject.project.phases.length} phases ·{" "}
        {proposal.proposedProject.project.tasks.length} tasks in the proposed project.
      </p>
    </div>
  );
}

function formatChangedField(
  taskId: string,
  field: string,
  proposal: ProjectTransformationResponse,
  phases: ProjectTransformationResponse["proposedProject"]["project"]["phases"],
): string {
  if (field !== "phaseId") return field;
  const task = proposal.proposedProject.project.tasks.find((item) => item.id === taskId);
  const phase = phases.find(
    (item) => item.id === task?.phaseId || (item.ref !== null && item.ref === task?.phaseRef),
  );
  return phase ? `phase: ${phase.name}` : "phase: Unassigned";
}

function formatFieldName(field: string): string {
  return field === "phaseId" ? "phase" : field;
}

function formatFieldValue(
  field: string,
  value: unknown,
  phases: ProjectTransformationResponse["proposedProject"]["project"]["phases"],
): string {
  if (field !== "phaseId") return formatValue(value);
  if (value === null || value === undefined) return "Unassigned";
  const phase = phases.find((item) => item.id === value);
  return phase ? phase.name : "Unknown phase";
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return `${String(value.length)} items`;
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const label = record.name ?? record.title;
    return typeof label === "string" ? label : "Object";
  }
  return "Unknown value";
}

function ChangeList({
  title,
  items,
  empty,
}: {
  title: string;
  items: { id: string; label: string }[];
  empty: string;
}) {
  return (
    <section>
      <h3 className="mb-2 font-medium">{title}</h3>
      {items.length > 0 ? (
        <ul className="list-inside list-disc space-y-1">
          {items.map((item) => (
            <li key={item.id}>{item.label}</li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">{empty}</p>
      )}
    </section>
  );
}

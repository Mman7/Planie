"use client";

import { useState } from "react";
import { ChevronDown, LoaderCircle } from "lucide-react";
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
  type RecommendedPromptId,
  type ProjectTransformationResponse,
} from "@/lib/api";

export function ProjectTransformationDialog({
  projectId,
  onComplete,
  open,
  onOpenChange,
}: {
  projectId: string;
  onComplete: () => Promise<void>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [instruction, setInstruction] = useState("");
  const [quickPrompt, setQuickPrompt] = useState<RecommendedPromptId | "">("");
  const [proposal, setProposal] = useState<ProjectTransformationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [rawResponseOpen, setRawResponseOpen] = useState(false);
  const [destructiveAcknowledged, setDestructiveAcknowledged] = useState(false);

  const generate = async () => {
    setLoading(true);
    setError("");
    try {
      setDestructiveAcknowledged(false);
      setProposal(
        await generateProjectTransformation(projectId, instruction, quickPrompt || undefined),
      );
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
      await confirmProjectTransformation(projectId, proposal.proposalId, destructiveAcknowledged);
      await onComplete();
      setProposal(null);
      setInstruction("");
      setQuickPrompt("");
      onOpenChange(false);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "Unable to apply this proposal");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-1rem)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden sm:max-w-130">
        <DialogHeader>
          <DialogTitle>{proposal ? "Review AI changes" : "Transform this project"}</DialogTitle>
          {!proposal && (
            <DialogDescription>
              Describe the changes. You will review the proposal before anything is saved.
            </DialogDescription>
          )}
        </DialogHeader>
        {proposal ? (
          <ProposalPreview
            proposal={proposal}
            destructiveAcknowledged={destructiveAcknowledged}
            onDestructiveAcknowledgedChange={setDestructiveAcknowledged}
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <span className="block text-sm font-medium">Quick prompt</span>
              <Select
                value={quickPrompt}
                onValueChange={(value) => {
                  const prompt = RECOMMENDED_PROMPTS.find((item) => item.id === value);
                  setQuickPrompt(prompt?.id ?? "");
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
                Choosing a prompt fills the instruction. You can generate from it without editing.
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
          destructive={Boolean(proposal?.changes.removed.length)}
          destructiveAcknowledged={destructiveAcknowledged}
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

const RECOMMENDED_PROMPTS: { id: RecommendedPromptId; label: string; instruction: string }[] = [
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
  destructive,
  destructiveAcknowledged,
}: {
  hasProposal: boolean;
  canGenerate: boolean;
  loading: boolean;
  onGenerate: () => Promise<void>;
  onReject: () => Promise<void>;
  onConfirm: () => Promise<void>;
  onViewRawResponse: () => void;
  destructive: boolean;
  destructiveAcknowledged: boolean;
}) {
  return (
    <DialogFooter>
      {hasProposal ? (
        <div className="grid w-full grid-cols-3 gap-2">
          <Button
            className="w-full"
            variant="outline"
            disabled={loading}
            onClick={() => {
              void onReject();
            }}
          >
            Discard
          </Button>
          <Button
            className="w-full"
            variant="outline"
            disabled={loading}
            onClick={onViewRawResponse}
          >
            AI details
          </Button>
          <Button
            className="w-full"
            variant={destructive ? "destructive" : "default"}
            disabled={loading || (destructive && !destructiveAcknowledged)}
            onClick={() => {
              void onConfirm();
            }}
          >
            {loading && <LoaderCircle className="animate-spin" />} Apply changes
          </Button>
        </div>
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

export function ProposalPreview({
  proposal,
  destructiveAcknowledged = false,
  onDestructiveAcknowledgedChange,
}: {
  proposal: ProjectTransformationResponse;
  destructiveAcknowledged?: boolean;
  onDestructiveAcknowledgedChange?: (acknowledged: boolean) => void;
}) {
  const addedGroups = buildWebAddedGroups(proposal);
  const movedGroups = buildWebMovedGroups(proposal);
  const removedGroups = buildWebRemovedGroups(proposal);
  const updatedItems = buildWebUpdatedItems(proposal);

  const addedCount = proposal.changes.added.length;
  const updatedCount = proposal.changes.updated.length;
  const removedCount = proposal.changes.removed.length;

  return (
    <div className="min-h-0 space-y-3 overflow-y-auto px-1 py-1 text-sm">
      <section className="rounded-lg border border-[#dfe2eb] bg-[#f7f8fb] p-3">
        <p className="text-[11px] font-bold uppercase text-[#6867d8]">What changed</p>
        <p className="mt-1 leading-5 text-foreground">
          {proposal.summary || "Review the proposed project changes before applying them."}
        </p>
      </section>

      {proposal.taskReplacements.map((replacement) => {
        const taskTitle = (id: string) =>
          proposal.originalProject.tasks.find((task) => task.id === id)?.title ?? id;
        return (
          <section
            key={`split-replace-${replacement.originalTaskId}`}
            className="space-y-2 rounded-lg border border-amber-300 bg-amber-50/60 p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase text-amber-800">SPLIT_REPLACE</p>
              <span className="rounded bg-destructive/10 px-2 py-0.5 text-xs font-semibold text-destructive">
                Original removed on confirmation
              </span>
            </div>
            <p className="font-semibold text-foreground">
              {replacement.originalTaskTitle}
              <span className="ml-1 font-normal text-muted-foreground">
                ({replacement.originalTaskId})
              </span>
            </p>
            <p className="text-xs font-medium text-muted-foreground">Replaced by</p>
            <ol className="list-inside list-decimal space-y-1 text-sm">
              {replacement.replacementTasks.map((task) => (
                <li key={task.ref}>
                  {task.title} <span className="text-xs text-muted-foreground">[{task.ref}]</span>
                </li>
              ))}
            </ol>
            <div className="space-y-1 border-t border-amber-200 pt-2 text-xs text-muted-foreground">
              <p>
                Incoming dependencies go to the first replacement:{" "}
                {replacement.dependencyMapping.incoming.length
                  ? replacement.dependencyMapping.incoming.map(taskTitle).join(", ")
                  : "none"}
              </p>
              <p>
                Existing tasks that depended on the original now depend on the final replacement:{" "}
                {replacement.dependencyMapping.outgoing.length
                  ? replacement.dependencyMapping.outgoing.map(taskTitle).join(", ")
                  : "none"}
              </p>
            </div>
          </section>
        );
      })}

      {proposal.orderingChanges.length > 0 && (
        <section className="space-y-1 rounded-lg border border-[#dfe2eb] bg-white p-3">
          <p className="text-[11px] font-bold uppercase text-[#6867d8]">Ordering changes</p>
          {proposal.orderingChanges.map((change) => (
            <p key={`${change.entityType}-${change.entityId}`}>
              {change.entityTitle}: position {change.fromPosition} to {change.toPosition}
              {change.phaseName ? ` in ${change.phaseName}` : ""}
            </p>
          ))}
        </section>
      )}

      {proposal.dependencyChanges.length > 0 && (
        <section className="space-y-1 rounded-lg border border-[#dfe2eb] bg-white p-3">
          <p className="text-[11px] font-bold uppercase text-[#6867d8]">Dependency changes</p>
          {proposal.dependencyChanges.map((change, index) => (
            <p key={`${change.action}-${String(index)}`}>
              {change.action === "ADDED" ? "Added" : "Removed"}: {change.taskTitle} depends on{" "}
              {change.dependsOnTitle}
            </p>
          ))}
        </section>
      )}

      <div className="grid grid-cols-3 gap-2">
        <PreviewStat label="Added" count={addedCount} tone="text-emerald-700" />
        <PreviewStat label="Updated" count={updatedCount} tone="text-[#6867d8]" />
        <PreviewStat label="Removed" count={removedCount} tone="text-destructive" />
      </div>

      {addedGroups.map((group) => (
        <PreviewGroup
          key={`added-${group.title}`}
          heading="Added to"
          title={group.title}
          countLabel={`${String(group.items.length)} new ${group.items.length === 1 ? "task" : "tasks"}`}
          items={group.items.map((item) => ({ id: item.id, title: item.title, badge: "New" }))}
          tone="emerald"
        />
      ))}

      {movedGroups.map((group) => (
        <PreviewGroup
          key={`moved-${group.title}`}
          heading="Moved into"
          title={group.title}
          countLabel={`${String(group.items.length)} ${group.items.length === 1 ? "task" : "tasks"}`}
          items={group.items.map((item) => ({
            id: item.id,
            title: item.title,
            detail: item.detail,
          }))}
          tone="violet"
        />
      ))}

      {updatedItems.length > 0 && (
        <PreviewGroup
          heading="Updated"
          title="Task details"
          countLabel={`${String(updatedItems.length)} ${updatedItems.length === 1 ? "task" : "tasks"}`}
          items={updatedItems.map((item) => ({
            id: item.id,
            title: item.title,
            detail: item.detail,
          }))}
          tone="violet"
        />
      )}

      {removedGroups.map((group) => (
        <PreviewGroup
          key={`removed-${group.title}`}
          heading="Removed from"
          title={group.title}
          countLabel={`${String(group.items.length)} ${group.items.length === 1 ? "task" : "tasks"}`}
          items={group.items.map((item) => ({
            id: item.id,
            title: item.title,
            badge: "Removed",
          }))}
          tone="red"
        />
      ))}

      {removedCount > 0 && (
        <label className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={destructiveAcknowledged}
            onChange={(event) => onDestructiveAcknowledgedChange?.(event.target.checked)}
          />
          {proposal.taskReplacements.length > 0
            ? "I understand each original task listed above will be removed after its replacements are created."
            : "I understand these removed phases or tasks will be permanently deleted."}
        </label>
      )}

      <p className="pb-1 text-xs text-muted-foreground">
        {proposal.proposedProject.project.phases.length} phases ·{" "}
        {proposal.proposedProject.project.tasks.length} tasks in the proposed project
      </p>
    </div>
  );
}

type WebPreviewItem = {
  id: string;
  title: string;
  detail?: string;
  badge?: string;
};

type WebPreviewGroup = {
  title: string;
  items: WebPreviewItem[];
};

function PreviewStat({ label, count, tone }: { label: string; count: number; tone: string }) {
  return (
    <div className="min-h-20.5 rounded-lg border border-[#dfe2eb] bg-white p-3">
      <p className={`text-[22px] font-bold ${tone}`}>{String(count)}</p>
      <p className="mt-1 text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function PreviewGroup({
  heading,
  title,
  countLabel,
  items,
  tone,
}: {
  heading: string;
  title: string;
  countLabel: string;
  items: WebPreviewItem[];
  tone: "emerald" | "violet" | "red";
}) {
  const toneClasses = {
    emerald: "text-emerald-700",
    violet: "text-[#6867d8]",
    red: "text-destructive",
  };
  const dotClasses = {
    emerald: "bg-emerald-600",
    violet: "bg-[#6867d8]",
    red: "bg-destructive",
  };
  return (
    <details open className="overflow-hidden rounded-lg border border-[#dfe2eb] bg-white">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <div className="min-w-0">
          <p className={`text-[11px] font-bold uppercase ${toneClasses[tone]}`}>{heading}</p>
          <p className={`mt-0.5 truncate text-[15px] font-bold ${toneClasses[tone]}`}>{title}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className={`text-xs font-bold ${toneClasses[tone]}`}>{countLabel}</span>
          <ChevronDown className="size-4 text-muted-foreground transition-transform in-[[open]]:rotate-180" />
        </div>
      </summary>
      <div className="divide-y divide-[#e6e8ef] border-t border-[#e6e8ef]">
        {items.map((item) => (
          <div key={item.id} className="flex items-center gap-3 px-4 py-3">
            <span className={`h-2 w-2 shrink-0 rounded-full ${dotClasses[tone]}`} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-foreground">{item.title}</p>
              {item.detail && <p className="mt-0.5 text-xs text-muted-foreground">{item.detail}</p>}
            </div>
            {item.badge && (
              <span className={`shrink-0 text-xs font-bold ${toneClasses[tone]}`}>
                {item.badge}
              </span>
            )}
          </div>
        ))}
      </div>
    </details>
  );
}

function buildWebAddedGroups(proposal: ProjectTransformationResponse): WebPreviewGroup[] {
  const groups = new Map<string, WebPreviewGroup>();
  proposal.changes.added.forEach((change, index) => {
    const title = change.title ?? change.name ?? "Untitled";
    const destination =
      change.type === "phase"
        ? title
        : formatWebPhase(
            proposal.proposedProject.project.tasks.find((task) => task.title === title)?.phaseId ??
              proposal.proposedProject.project.tasks.find((task) => task.title === title)?.phaseRef,
            proposal,
          );
    const group = groups.get(destination) ?? { title: destination, items: [] };
    group.items.push({ id: `added-${String(index)}-${title}`, title });
    groups.set(destination, group);
  });
  return [...groups.values()].filter((group) => group.items.length > 0);
}

function buildWebMovedGroups(proposal: ProjectTransformationResponse): WebPreviewGroup[] {
  const groups = new Map<string, WebPreviewGroup>();
  for (const change of proposal.fieldChanges) {
    if (change.field !== "phaseId") continue;
    const destination = formatWebPhase(change.after, proposal);
    let from = formatWebPhase(change.before, proposal);
    if (from === "Unassigned")
      from = findWebPreviousPhase(proposal, change.entityId, change.entityName);
    const id = change.entityId ?? `${change.entityName}-${destination}`;
    const group = groups.get(destination) ?? { title: destination, items: [] };
    if (!group.items.some((item) => item.id === id)) {
      group.items.push({ id, title: change.entityName, detail: `from ${from}` });
    }
    groups.set(destination, group);
  }
  return [...groups.values()].filter((group) => group.items.length > 0);
}

function findWebPreviousPhase(
  proposal: ProjectTransformationResponse,
  entityId: string | null,
  entityName: string,
): string {
  const originalTask = proposal.originalProject.tasks.find(
    (item) => item.id === entityId || item.title === entityName,
  );
  if (!originalTask || !("phaseId" in originalTask) || !originalTask.phaseId) return "Unassigned";
  return (
    proposal.originalProject.phases.find((phase) => phase.id === originalTask.phaseId)?.name ??
    "Unassigned"
  );
}

function buildWebRemovedGroups(proposal: ProjectTransformationResponse): WebPreviewGroup[] {
  const groups = new Map<string, WebPreviewGroup>();
  for (const id of proposal.changes.removed) {
    const task = proposal.originalProject.tasks.find((item) => item.id === id);
    const phase = proposal.originalProject.phases.find((item) => item.id === id);
    const title = task?.title ?? phase?.name ?? "Removed item";
    const source = task ? "Current project" : (phase?.name ?? "Removed");
    const group = groups.get(source) ?? { title: source, items: [] };
    group.items.push({ id, title, badge: "Removed" });
    groups.set(source, group);
  }
  return [...groups.values()].filter((group) => group.items.length > 0);
}

function buildWebUpdatedItems(proposal: ProjectTransformationResponse): WebPreviewItem[] {
  return proposal.changes.updated
    .filter((change) => !change.fields.every((field) => field === "phaseId"))
    .map((change) => ({
      id: `${change.type}-${change.id}`,
      title: change.title,
      detail: change.fields.filter((field) => field !== "phaseId").join(", "),
    }))
    .filter((item) => item.detail);
}

function formatWebPhase(value: unknown, proposal: ProjectTransformationResponse): string {
  if (value === null || value === undefined) return "Unassigned";
  if (typeof value === "string") {
    const proposedPhase = proposal.proposedProject.project.phases.find(
      (item) => item.id === value || item.ref === value,
    );
    if (proposedPhase) return proposedPhase.name;

    const originalPhase = proposal.originalProject.phases.find((item) => item.id === value);
    if (originalPhase) return originalPhase.name;

    const originalTask = proposal.originalProject.tasks.find((item) => item.id === value);
    if (originalTask) {
      const taskPhase = proposal.originalProject.phases.find(
        (item) => item.id === (originalTask as { phaseId?: string | null }).phaseId,
      );
      if (taskPhase) return taskPhase.name;
    }
  }
  if (typeof value === "object" && "name" in value) {
    const name = (value as { name?: unknown }).name;
    if (typeof name === "string") return name;
  }
  return "Unassigned";
}

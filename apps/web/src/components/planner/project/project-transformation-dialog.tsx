"use client";

import { useState } from "react";
import { ArrowDown, ArrowRight, ChevronDown, LoaderCircle } from "lucide-react";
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
        />
      </DialogContent>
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
  destructive,
  destructiveAcknowledged,
}: {
  hasProposal: boolean;
  canGenerate: boolean;
  loading: boolean;
  onGenerate: () => Promise<void>;
  onReject: () => Promise<void>;
  onConfirm: () => Promise<void>;
  destructive: boolean;
  destructiveAcknowledged: boolean;
}) {
  return (
    <DialogFooter>
      {hasProposal ? (
        <div className="grid w-full grid-cols-2 gap-2">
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
  const replacementCount = proposal.taskReplacements.reduce(
    (count, replacement) => count + replacement.replacementTasks.length,
    0,
  );

  return (
    <div className="min-h-0 space-y-3 overflow-y-auto px-1 py-1 text-sm">
      <section className="flex items-center justify-between gap-3 rounded-lg border border-[#dfe2eb] bg-[#f7f8fb] p-3">
        <div>
          <p className="text-lg font-bold text-foreground">
            {proposal.taskReplacements.length > 0
              ? `${String(proposal.taskReplacements.length)} ${proposal.taskReplacements.length === 1 ? "task" : "tasks"} split into ${String(replacementCount)}`
              : `${String(addedCount + updatedCount + removedCount)} proposed changes`}
          </p>
          <p className="text-xs text-muted-foreground">Before → after</p>
        </div>
        <div className="flex shrink-0 gap-1.5 text-xs font-bold">
          {addedCount > 0 && (
            <span className="rounded-full bg-emerald-100 px-2 py-1 text-emerald-800">+{addedCount}</span>
          )}
          {updatedCount > 0 && (
            <span className="rounded-full bg-violet-100 px-2 py-1 text-violet-800">~{updatedCount}</span>
          )}
          {removedCount > 0 && (
            <span className="rounded-full bg-rose-100 px-2 py-1 text-rose-800">−{removedCount}</span>
          )}
        </div>
      </section>

      {removedCount > 0 && (
        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-900">
          <input
            type="checkbox"
            checked={destructiveAcknowledged}
            onChange={(event) => onDestructiveAcknowledgedChange?.(event.target.checked)}
          />
          {proposal.taskReplacements.length > 0
            ? "Remove the original task after creating replacements"
            : "Confirm permanent removal of listed items"}
        </label>
      )}

      {proposal.taskReplacements.map((replacement) => {
        const taskTitle = (id: string) =>
          proposal.originalProject.tasks.find((task) => task.id === id)?.title ?? "Another task";
        return (
          <section
            key={`split-replace-${replacement.originalTaskId}`}
            className="space-y-2 rounded-lg border border-[#dfe2eb] bg-white p-3"
          >
            <p className="w-fit rounded bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
              split replace
            </p>
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-rose-700">Before · removed</p>
              <p className="mt-0.5 font-semibold text-foreground">{replacement.originalTaskTitle}</p>
            </div>
            <div className="flex justify-center text-muted-foreground">
              <ArrowDown className="size-4" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              {replacement.replacementTasks.map((task, index) => (
                <div key={task.ref} className="flex items-center gap-2 rounded-md border border-emerald-200 px-3 py-2">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[10px] font-bold text-emerald-800">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 font-medium text-foreground">{task.title}</span>
                  {index < replacement.replacementTasks.length - 1 && (
                    <ArrowDown className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
                  )}
                </div>
              ))}
            </div>
            {(replacement.dependencyMapping.incoming.length > 0 ||
              replacement.dependencyMapping.outgoing.length > 0) && (
              <div className="space-y-1 border-t border-[#e6e8ef] pt-2 text-xs text-muted-foreground">
                {replacement.dependencyMapping.incoming.length > 0 && (
                  <p className="flex flex-wrap items-center gap-1">
                    <span className="font-semibold text-foreground">Starts after</span>
                {replacement.dependencyMapping.incoming.length
                  ? replacement.dependencyMapping.incoming.map(taskTitle).join(", ")
                  : "none"}
                    <ArrowRight className="size-3" aria-hidden="true" />
                    {replacement.replacementTasks[0]?.title}
                  </p>
                )}
                {replacement.dependencyMapping.outgoing.length > 0 && (
                  <p className="flex flex-wrap items-center gap-1">
                    {replacement.replacementTasks.at(-1)?.title}
                    <ArrowRight className="size-3" aria-hidden="true" />
                    <span className="font-semibold text-foreground">Unblocks</span>
                    {replacement.dependencyMapping.outgoing.map(taskTitle).join(", ")}
                  </p>
                )}
              </div>
            )}
          </section>
        );
      })}

      {proposal.taskReplacements.length > 0 && proposal.summary && (
        <details className="rounded-lg border border-[#dfe2eb] bg-white px-3 py-2">
          <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">
            Why split this task?
          </summary>
          <p className="pt-2 text-xs leading-5 text-muted-foreground">{proposal.summary}</p>
        </details>
      )}

      {(proposal.orderingChanges.length > 0 ||
        proposal.dependencyChanges.length > 0 ||
        addedGroups.length > 0 ||
        movedGroups.length > 0 ||
        updatedItems.length > 0 ||
        removedGroups.length > 0) && (
        <details className="rounded-lg border border-[#dfe2eb] bg-white">
          <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-xs font-semibold text-muted-foreground [&::-webkit-details-marker]:hidden">
            Other changes
            <ChevronDown className="size-4" aria-hidden="true" />
          </summary>
          <div className="space-y-2 border-t border-[#e6e8ef] p-2">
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
          </div>
        </details>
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
    <details className="overflow-hidden rounded-lg border border-[#dfe2eb] bg-white">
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

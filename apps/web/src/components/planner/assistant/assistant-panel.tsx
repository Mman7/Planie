"use client";

import { useState } from "react";
import { Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  confirmProjectTransformation,
  generateProjectTransformation,
  rejectProjectTransformation,
  type ProjectTransformationResponse,
} from "@/lib/api";
import type { Project } from "@/lib/planner-types";
import { cn } from "@/lib/utils";
import { usePlannerLayout } from "@/hooks/planner/usePlannerLayout";

const QUICK_ACTIONS = [
  {
    label: "Suggest missing tasks",
    instruction: "Suggest missing tasks for this project and add them.",
  },
  {
    label: "Check for risks",
    instruction: "Review this project for risks and add tasks that mitigate them.",
  },
];

type AssistantMessage = { id: string; role: "user" | "assistant"; text: string };

function summarizeChanges(changes: ProjectTransformationResponse["changes"]): string {
  const parts = [
    changes.added.length && `${String(changes.added.length)} added`,
    changes.updated.length && `${String(changes.updated.length)} updated`,
    changes.removed.length && `${String(changes.removed.length)} removed`,
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : "no changes";
}

function formatProposalDate(date: string | null): string {
  if (!date) return "Not scheduled";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(`${date}T00:00:00`));
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function AssistantHeading({ projectName, onClose }: { projectName: string; onClose: () => void }) {
  return (
    <div className="flex items-center gap-2 border-b border-[#f0f1f5] p-3">
      <Button
        variant="ghost"
        size="icon"
        className="rounded-full bg-[#f0edfa] text-[#7663c8]"
        onClick={onClose}
        aria-label="Collapse assistant"
        aria-expanded={true}
      >
        <Sparkles />
      </Button>
      <div className="min-w-0 pr-8 xl:pr-0">
        <p className="text-sm font-semibold">Assistant</p>
        <p className="truncate text-[11px] text-[#568568]">Ready · {projectName}</p>
      </div>
    </div>
  );
}

function AssistantComposer({
  value,
  disabled,
  placeholder,
  onChange,
  onSend,
}: {
  value: string;
  disabled: boolean;
  placeholder: string;
  onChange: (value: string) => void;
  onSend: () => void;
}) {
  return (
    <form
      className="border-t border-[#f0f1f5] p-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSend();
      }}
    >
      <div className="flex items-center gap-2 rounded-md border border-[#e2e4ec] px-3 py-2">
        <input
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          disabled={disabled}
          placeholder={placeholder}
          aria-label="Ask about your plan"
          className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-[#8b8c9d] disabled:cursor-not-allowed"
        />
        <button
          type="submit"
          disabled={disabled || !value.trim()}
          aria-label="Send"
          className="text-[#7663c8] disabled:text-[#c4c6d3]"
        >
          <Send size={14} />
        </button>
      </div>
    </form>
  );
}

function ProposalReview({
  proposal,
  busy,
  onReject,
  onApply,
}: {
  proposal: ProjectTransformationResponse;
  busy: boolean;
  onReject: () => void;
  onApply: (acknowledgeDeletions: boolean) => void;
}) {
  const [destructiveAcknowledged, setDestructiveAcknowledged] = useState(false);
  const destructive = proposal.changes.removed.length > 0;
  return (
    <div className="space-y-2 rounded-lg border border-[#e4dff5] bg-white p-3 text-xs">
      <p className="font-medium">Review the proposal</p>
      <p className="text-[#77788a]">{summarizeChanges(proposal.changes)}</p>
      <div className="max-h-48 space-y-2 overflow-y-auto rounded-md bg-[#f8f7fc] p-2">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-[#77788a]">
          Proposed dates
        </p>
        {proposal.proposedProject.project.phases.map((phase) => (
          <div key={`phase-${phase.id ?? phase.name}`} className="flex justify-between gap-3">
            <span className="min-w-0 truncate">Phase: {phase.name}</span>
            <span className="shrink-0 text-[#77788a]">
              {formatProposalDate(phase.startDate)} - {formatProposalDate(phase.dueDate)}
            </span>
          </div>
        ))}
        {proposal.proposedProject.project.tasks.map((task) => (
          <div key={`task-${task.id ?? task.title}`} className="flex justify-between gap-3">
            <span className="min-w-0 truncate">Task: {task.title}</span>
            <span className="shrink-0 text-[#77788a]">
              {formatProposalDate(task.startDate)} - {formatProposalDate(task.dueDate)}
            </span>
          </div>
        ))}
        {proposal.proposedProject.project.newMilestones?.map((item) => (
          <div key={`${item.title}:${item.dueDate}`} className="flex justify-between gap-3">
            <span>Milestone: {item.title}</span>
            <span>{formatProposalDate(item.dueDate)}</span>
          </div>
        ))}
      </div>
      {destructive && (
        <label className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-2 text-red-800">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={destructiveAcknowledged}
            onChange={(event) => {
              setDestructiveAcknowledged(event.target.checked);
            }}
          />
          I understand {proposal.changes.removed.length} removed{" "}
          {proposal.changes.removed.length === 1 ? "entity" : "entities"} will be permanently
          deleted.
        </label>
      )}
      <details className="rounded-md border border-[#eceaf3] bg-[#fbfbfd]">
        <summary className="cursor-pointer px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-[#77788a]">
          AI response debugger
        </summary>
        <pre className="max-h-64 overflow-auto border-t border-[#eceaf3] p-2 text-[10px] leading-relaxed text-[#555666]">
          {JSON.stringify(proposal, null, 2)}
        </pre>
      </details>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={onReject} disabled={busy}>
          Reject
        </Button>
        <Button
          size="sm"
          onClick={() => {
            onApply(destructiveAcknowledged);
          }}
          disabled={busy || (destructive && !destructiveAcknowledged)}
        >
          Apply
        </Button>
      </div>
    </div>
  );
}

function ActionResponseDebugger({
  action,
  response,
}: {
  action: "confirm" | "reject";
  response: unknown;
}) {
  return (
    <details className="rounded-lg border border-[#e4e6ed] bg-[#fbfbfd] text-xs">
      <summary className="cursor-pointer px-3 py-2 font-medium text-[#77788a]">
        Last {action} response debugger
      </summary>
      <pre className="max-h-64 overflow-auto border-t border-[#e4e6ed] p-3 text-[10px] leading-relaxed text-[#555666]">
        {JSON.stringify(response, null, 2)}
      </pre>
    </details>
  );
}

export function AssistantPanel({ project, onClose }: { project: Project; onClose: () => void }) {
  const { refreshProjects } = usePlannerLayout();
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [pending, setPending] = useState<ProjectTransformationResponse | null>(null);
  const [lastActionResponse, setLastActionResponse] = useState<{
    action: "confirm" | "reject";
    response: unknown;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const blocked = isAssistantPanelBlocked(project, busy, pending);

  const addMessage = (role: AssistantMessage["role"], text: string) => {
    setMessages((current) => [...current, { id: crypto.randomUUID(), role, text }]);
  };

  const send = async (instruction: string) => {
    const text = instruction.trim();
    if (!text || blocked) return;
    addMessage("user", text);
    setInput("");
    setBusy(true);
    try {
      const response = await generateProjectTransformation(project.id, text);
      setPending(response);
      addMessage("assistant", `Proposal ready: ${summarizeChanges(response.changes)}.`);
    } catch (error) {
      addMessage("assistant", errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const apply = async (acknowledgeDeletions = false) => {
    if (!pending) return;
    setBusy(true);
    try {
      const response = await confirmProjectTransformation(
        project.id,
        pending.proposalId,
        acknowledgeDeletions,
      );
      setLastActionResponse({ action: "confirm", response });
      await refreshProjects();
      setPending(null);
      addMessage("assistant", "Changes applied to the project.");
    } catch (error) {
      addMessage("assistant", errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const reject = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      const response = await rejectProjectTransformation(project.id, pending.proposalId);
      setLastActionResponse({ action: "reject", response });
    } catch (error) {
      addMessage("assistant", errorMessage(error));
    } finally {
      setPending(null);
      setBusy(false);
      addMessage("assistant", "Proposal rejected. Nothing changed.");
    }
  };

  return (
    <div className="flex h-full flex-col">
      <AssistantHeading projectName={project.name} onClose={onClose} />
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && (
          <div className="rounded-lg bg-[#f0f2f7] p-3 text-xs leading-relaxed">
            Ask me to change your plan, for example “add a testing phase with two tasks”.
          </div>
        )}
        {messages.map((message) => (
          <div
            key={message.id}
            className={cn(
              "rounded-lg p-3 text-xs leading-relaxed",
              message.role === "user" ? "ml-auto bg-[#f0edfa]" : "bg-[#f0f2f7]",
            )}
          >
            {message.text}
          </div>
        ))}
        {pending && (
          <ProposalReview
            proposal={pending}
            busy={busy}
            onReject={() => void reject()}
            onApply={(acknowledgeDeletions) => void apply(acknowledgeDeletions)}
          />
        )}
        {lastActionResponse && <ActionResponseDebugger {...lastActionResponse} />}
        {QUICK_ACTIONS.map((action) => (
          <Button
            key={action.label}
            variant="outline"
            className="w-full justify-start text-xs text-[#7663c8]"
            disabled={blocked}
            onClick={() => void send(action.instruction)}
          >
            {action.label}
          </Button>
        ))}
      </div>
      <AssistantComposer
        value={input}
        disabled={blocked}
        placeholder={project.id ? "Ask about your plan..." : "Select a project first"}
        onChange={setInput}
        onSend={() => {
          void send(input);
        }}
      />
    </div>
  );
}

function isAssistantPanelBlocked(
  project: Project,
  busy: boolean,
  pending: ProjectTransformationResponse | null,
): boolean {
  return (
    !project.id ||
    project.archived === true ||
    project.accessRole === "VIEWER" ||
    busy ||
    pending !== null
  );
}

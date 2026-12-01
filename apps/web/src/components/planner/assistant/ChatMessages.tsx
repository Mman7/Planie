import { useEffect, useRef, useState } from "react";
import { Check, CircleAlert, LoaderCircle, Sparkles } from "lucide-react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import type { ChatMessage, Decision } from "./assistant-api";

const PROPOSAL = z.object({
  projectId: z.string(),
  expiresAt: z.number(),
  changes: z.array(
    z.object({
      kind: z.string(),
      name: z.string(),
      completed: z.boolean().optional(),
      fields: z.record(z.string(), z.unknown()),
    }),
  ),
});
const RECEIPT = z.object({ proposalId: z.string(), decision: z.enum(["confirm", "reject"]) });
const DETAILS = z.object({
  events: z.array(z.object({ name: z.string(), ok: z.boolean() })).default([]),
  metrics: z
    .object({
      progress: z.number(),
      completed: z.number(),
      incomplete: z.number(),
      overdue: z.number(),
      blocked: z.number(),
    })
    .optional(),
});
const FIELD_LABELS: Record<string, string> = {
  endDate: "Due date",
  dueDate: "Due date",
  startDate: "Start date",
  estimatedMinutes: "Estimate (minutes)",
  isOnHold: "On hold",
};
const TOOL_LABELS: Record<string, string> = {
  analyze_project_risks: "Project risk indicators",
  get_project_overview: "Project overview",
  get_project_progress: "Project progress",
  get_project_tasks: "Project tasks",
  get_task_details: "Task details",
  get_phase_details: "Phase details",
  get_blocked_tasks: "Blocked tasks",
  get_upcoming_deadlines: "Upcoming deadlines",
};

function displayValue(value: unknown) {
  if (value === null) {
    return "Cleared";
  }
  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === "string").join(", ") || "None";
  }
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }
  return "";
}

interface ProposalProps {
  data: z.infer<typeof PROPOSAL>;
  decision?: Decision;
  busy: boolean;
  projectMatches: boolean;
  onDecision: (decision: Decision, acknowledge: boolean) => void;
}

interface ProposalNoticeProps {
  expired: boolean;
  projectMatches: boolean;
}

function ProposalNotice({ expired, projectMatches }: ProposalNoticeProps) {
  if (expired) {
    return <span className="text-sm text-muted-foreground">Proposal expired.</span>;
  }
  if (!projectMatches) {
    return (
      <span className="text-sm text-muted-foreground">
        Switch to the proposal’s project to confirm.
      </span>
    );
  }
  return null;
}

function ProposalControls({ data, decision, busy, projectMatches, onDecision }: ProposalProps) {
  const [acknowledged, setAcknowledged] = useState(false);
  const [expired, setExpired] = useState(() => Date.now() >= data.expiresAt);
  useEffect(() => {
    const timeout = window.setTimeout(
      () => {
        setExpired(true);
      },
      Math.max(0, data.expiresAt - Date.now()),
    );
    return () => {
      window.clearTimeout(timeout);
    };
  }, [data.expiresAt]);
  const destructive = data.changes.some(({ kind }) => kind === "Delete task");
  const completed = data.changes.some((change) => change.completed);
  if (decision) {
    return (
      <p className="mt-3 flex items-center gap-2 text-sm">
        <Check className="size-4" />
        {decision === "confirm" ? "Changes applied" : "Changes rejected"}
      </p>
    );
  }
  // A proposal stays visible in history after a project switch, but can only apply to its original project.
  const canConfirm = !busy && !expired && projectMatches && (!destructive || acknowledged);
  return (
    <>
      {destructive && (
        <label className="mt-3 flex items-start gap-2 text-sm text-red-800">
          <input
            type="checkbox"
            className="mt-1"
            checked={acknowledged}
            onChange={(event) => {
              setAcknowledged(event.target.checked);
            }}
          />
          {completed
            ? "I understand this permanently deletes a completed task."
            : "I understand these task deletions are permanent."}
        </label>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          disabled={!canConfirm}
          onClick={() => {
            onDecision("confirm", acknowledged);
          }}
        >
          Confirm changes
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => {
            onDecision("reject", false);
          }}
        >
          Reject
        </Button>
        <ProposalNotice expired={expired} projectMatches={projectMatches} />
      </div>
    </>
  );
}

function ActionProposal(props: ProposalProps) {
  const { data } = props;
  return (
    <section
      aria-label="Proposed project changes"
      className="mt-3 rounded-xl border border-[#e6e0f4] bg-[#faf8ff] p-4"
    >
      <h3 className="font-semibold">Proposed project changes</h3>
      <ul className="mt-3 space-y-3">
        {data.changes.map(({ kind, name, fields }, index) => (
          <li key={index} className="border-t border-[#ebe6f5] pt-2">
            <p>
              <span className="mr-2 text-xs text-[#625697]">{kind}</span>
              <strong>{name}</strong>
            </p>
            <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
              {Object.entries(fields).map(([field, value]) => (
                <div key={field} className="contents">
                  <dt className="capitalize text-muted-foreground">
                    {FIELD_LABELS[field] ?? field}
                  </dt>
                  <dd className="break-words whitespace-pre-wrap">{displayValue(value)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <ProposalControls {...props} />
    </section>
  );
}

interface ResponseDetailsProps {
  metadata: unknown;
}

function ResponseDetails({ metadata }: ResponseDetailsProps) {
  const details = DETAILS.safeParse(metadata);
  if (!details.success) {
    return null;
  }
  const { events, metrics } = details.data;
  return (
    <>
      {events.length > 0 && (
        <ul
          aria-label="Information checked"
          className="mb-2 flex flex-wrap gap-2 text-xs text-muted-foreground"
        >
          {events.map(({ name, ok }, index) => {
            const Icon = ok ? Check : CircleAlert;
            return (
              <li className="flex items-center gap-1" key={index}>
                <Icon className="size-3" />
                {TOOL_LABELS[name] ?? "Project information"}
                {!ok && " unavailable"}
              </li>
            );
          })}
        </ul>
      )}
      {metrics && (
        <details className="mt-3 text-xs text-muted-foreground">
          <summary className="cursor-pointer">Project metrics</summary>
          <p className="mt-1">
            {metrics.progress}% complete · {metrics.completed} completed · {metrics.incomplete} open
            · {metrics.overdue} overdue · {metrics.blocked} blocked
          </p>
        </details>
      )}
    </>
  );
}

interface ChatEntryProps {
  message: ChatMessage;
  projectId: string | null;
  decision?: Decision;
  busy: boolean;
  onDecision: (decision: Decision, acknowledge: boolean) => void;
}

function ChatEntry({ message, projectId, decision, busy, onDecision }: ChatEntryProps) {
  if (message.role === "USER") {
    return (
      <div className="ml-auto max-w-[88%] space-y-2">
        <div className="rounded-2xl rounded-br-sm bg-[#f0ebfa] px-4 py-3 text-sm break-words whitespace-pre-wrap">
          {message.content}
        </div>
        {message.toolCalls?.map((tool) => (
          <details key={tool.id} className="rounded-md border px-3 py-2 text-xs">
            <summary className="cursor-pointer break-all">
              {TOOL_LABELS[tool.name] ?? tool.name}
            </summary>
            <dl className="mt-2 space-y-1">
              <dt>Arguments</dt>
              <dd>
                <pre className="max-h-48 overflow-auto">{tool.arguments}</pre>
              </dd>
              <dt>Result</dt>
              <dd>
                <pre className="max-h-48 overflow-auto">{JSON.stringify(tool.result, null, 2)}</pre>
              </dd>
            </dl>
          </details>
        ))}
      </div>
    );
  }
  if (message.role === "TOOL") {
    return null;
  }
  if (message.messageType === "ERROR") {
    return <p className="ml-9 rounded-lg bg-red-50 p-3 text-sm text-red-800">{message.content}</p>;
  }
  const proposal = PROPOSAL.safeParse(message.metadata);
  return (
    <article className="flex min-w-0 gap-3">
      <div className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#f0ebfa] text-[#7663c8]">
        <Sparkles className="size-4" />
      </div>
      <div className="min-w-0 flex-1 py-0.5 text-sm leading-relaxed">
        <div className="space-y-2 break-words [&_a]:text-[#5e4eb2] [&_a]:underline [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:overflow-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-3 [&_table]:block [&_table]:max-w-full [&_table]:overflow-auto [&_td]:border [&_td]:px-2 [&_th]:border [&_th]:px-2 [&_ul]:list-disc [&_ul]:pl-5">
          <Markdown skipHtml disallowedElements={["img"]} remarkPlugins={[remarkGfm]}>
            {message.content}
          </Markdown>
        </div>
        <ResponseDetails metadata={message.metadata} />
        {message.messageType === "ACTION_PROPOSAL" && proposal.success && (
          <ActionProposal
            data={proposal.data}
            decision={decision}
            busy={busy}
            projectMatches={proposal.data.projectId === projectId}
            onDecision={onDecision}
          />
        )}
      </div>
    </article>
  );
}

interface ChatMessagesProps {
  messages: ChatMessage[];
  projectId: string | null;
  busy: boolean;
  sending: boolean;
  tool: string;
  onDecision: (message: ChatMessage, decision: Decision, acknowledge: boolean) => void;
}

export function ChatMessages({
  messages,
  projectId,
  busy,
  sending,
  tool,
  onDecision,
}: ChatMessagesProps) {
  const end = useRef<HTMLDivElement>(null);
  const lastMessageId = messages.at(-1)?.id;
  useEffect(() => {
    if (lastMessageId || sending) {
      end.current?.scrollIntoView({ block: "end" });
    }
  }, [lastMessageId, sending]);
  const decisions = new Map<string, Decision>();
  for (const message of messages) {
    const receipt = RECEIPT.safeParse(message.metadata);
    if (receipt.success) {
      decisions.set(receipt.data.proposalId, receipt.data.decision);
    }
  }
  return (
    <div
      className="mx-auto w-full max-w-3xl space-y-5 px-4 py-6 sm:px-6"
      role="log"
      aria-label="Conversation messages"
    >
      {messages.map((message) => (
        <ChatEntry
          key={message.id}
          message={message}
          projectId={projectId}
          busy={busy}
          decision={decisions.get(message.id)}
          onDecision={(decision, acknowledge) => {
            onDecision(message, decision, acknowledge);
          }}
        />
      ))}
      {sending && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin" />{" "}
          {TOOL_LABELS[tool]
            ? "Checked " + TOOL_LABELS[tool].toLowerCase() + ". Preparing a response…"
            : "Planie is working on your request…"}
        </p>
      )}
      <div ref={end} />
    </div>
  );
}

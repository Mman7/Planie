import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSettingsStore, type WorkingTimeSettings } from "@/lib/settings";
import { useSendTurn } from "./useSendTurn";
import {
  assistantApi,
  type ChatInput,
  type ChatMessage,
  type Conversation,
  type Decision,
} from "@/components/planner/assistant/assistant-api";

const LIST_KEY = ["assistant", "conversations"];
const HISTORY_KEY = ["assistant", "messages"];
const CONVERSATION_PARAM = "conversation";

function conversationKey(id: string) {
  return ["assistant", "conversation", id];
}

function currentConversation() {
  return new URLSearchParams(window.location.search).get(CONVERSATION_PARAM) ?? "";
}

function navigateToConversation(id: string, replace = false) {
  if (currentConversation() === id) return;
  const url = new URL(window.location.href);
  if (id) url.searchParams.set(CONVERSATION_PARAM, id);
  else url.searchParams.delete(CONVERSATION_PARAM);
  if (replace) window.history.replaceState(null, "", url);
  else window.history.pushState(null, "", url);
}

function historyKey(id: string) {
  return [...HISTORY_KEY, id];
}

function useConversationHistory(conversationId: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: historyKey(conversationId),
    initialPageParam: "",
    queryFn: ({ pageParam }) => assistantApi.messages(conversationId, pageParam),
    getNextPageParam: (last) => (last.length === 50 ? last[0]?.id : undefined),
    enabled,
  });
}

function useConversationList(search: string) {
  const [query, setQuery] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search.trim());
    }, 250);
    return () => {
      window.clearTimeout(timer);
    };
  }, [search]);
  return useInfiniteQuery({
    queryKey: [...LIST_KEY, query],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => assistantApi.list(query, pageParam, signal),
    getNextPageParam: ({ nextCursor }) => nextCursor,
  });
}

function useSelectedConversation(id: string) {
  const selected = useQuery<Conversation | null>({
    queryKey: conversationKey(id),
    queryFn: () => assistantApi.get(id),
    enabled: Boolean(id),
    retry: false,
  });
  const history = useConversationHistory(id, Boolean(selected.data));
  return { selected, history, active: selected.data };
}

async function forgetConversation(client: ReturnType<typeof useQueryClient>, id: string) {
  const detail = conversationKey(id);
  const messages = historyKey(id);
  await Promise.all([
    client.cancelQueries({ queryKey: detail, exact: true }),
    client.cancelQueries({ queryKey: messages, exact: true }),
  ]);
  client.setQueryData(detail, null);
  client.setQueryData(messages, { pages: [[]], pageParams: [""] });
}

function schedulingSettings(settings?: WorkingTimeSettings) {
  if (!settings) {
    return undefined;
  }
  return { ...settings, workingDays: settings.workingDays.map((day) => (day + 1) % 7) };
}

function firstTitle(content: string) {
  return content.replace(/\s+/g, " ").slice(0, 65);
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Try again.";
}

function retryableMessage(messages: ChatMessage[]) {
  const replies = new Set(
    messages.filter((message) => message.role === "ASSISTANT").map((message) => message.requestId),
  );
  const message = [...messages]
    .reverse()
    .find((item) => item.role === "USER" && !replies.has(item.requestId));
  if (!message) return undefined;
  const metadata = message.metadata;
  const turn =
    metadata && typeof metadata === "object" && "turnOptions" in metadata
      ? metadata.turnOptions
      : undefined;
  const options =
    turn && typeof turn === "object" ? (turn as { timezone?: unknown; workingTime?: unknown }) : {};
  return {
    requestId: message.requestId,
    content: message.content,
    timezone: typeof options.timezone === "string" ? options.timezone : undefined,
    workingTime: options.workingTime as ChatInput["workingTime"],
  } satisfies ChatInput;
}

type Operation = "sending" | "saving" | "decision";

// An unanswered message keeps its request ID so it can resume after reopening the conversation.
// A reply in refreshed history supersedes the local retry, including replies from another tab.
function resolveRetry(pages: ChatMessage[][] | undefined, localRetry?: ChatInput) {
  const messages = pages?.toReversed().flat() ?? [];
  if (
    localRetry &&
    !messages.some(
      (message) => message.role === "ASSISTANT" && message.requestId === localRetry.requestId,
    )
  ) {
    return localRetry;
  }
  return retryableMessage(messages);
}

function useAssistantOperation() {
  const [busy, setBusy] = useState<Operation | null>(null);
  const [error, setError] = useState("");
  const lock = useRef(false);
  async function run(kind: Operation, operation: () => Promise<void>) {
    if (lock.current) {
      return;
    }
    lock.current = true;
    setBusy(kind);
    setError("");
    try {
      await operation();
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }

  return { busy, error, setError, run };
}

export function useAssistantChat(onApplied: () => Promise<void>) {
  const client = useQueryClient();
  const conversationId = useSearchParams().get(CONVERSATION_PARAM) ?? "";
  const [search, setSearch] = useState("");
  const [draftProject, setDraftProject] = useState<string | null>(null);
  const { busy, error, setError, run } = useAssistantOperation();
  const {
    retryInput: localRetry,
    setRetryInput,
    sendTurn,
    tool,
    pending,
  } = useSendTurn(
    {
      conversations: LIST_KEY,
      history: historyKey,
    },
    conversationId,
  );
  const conversations = useConversationList(search);
  const { selected, history, active } = useSelectedConversation(conversationId);
  const projectId = active ? active.projectId : draftProject;

  const retryInput = resolveRetry(history.data?.pages, localRetry);

  function recordConversation(conversation: Conversation) {
    client.setQueryData(conversationKey(conversation.id), conversation);
  }

  function open(id: string) {
    navigateToConversation(id);
    setError("");
  }

  async function send(input: ChatInput, target = conversationId) {
    await run("sending", async () => {
      setRetryInput(input, target);
      let id = target;
      if (!id) {
        const created = await assistantApi.create({ projectId, title: firstTitle(input.content) });
        id = created.id;
        recordConversation(created);
        if (currentConversation() === target) navigateToConversation(id);
      }
      await sendTurn(id, input);
    });
  }

  return {
    active,
    projectId,
    busy,
    error,
    retryInput,
    tool,
    pending,
    history,
    conversationId,
    selected,
    conversations,
    search,
    setSearch,
    open,
    send(content: string) {
      const settings = useSettingsStore.getState().original;
      return send({
        content,
        requestId: crypto.randomUUID(),
        workingTime: schedulingSettings(settings?.workingTime),
        timezone: settings?.calendar.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
    },
    retry: () => {
      if (retryInput) {
        void send(retryInput);
      }
    },
    newConversation() {
      setDraftProject(projectId);
      open("");
    },
    changeProject(next: string | null) {
      if (!active) {
        setDraftProject(next);
        return;
      }
      void run("saving", async () => {
        recordConversation(await assistantApi.update(active.id, { projectId: next }));
        await client.invalidateQueries({ queryKey: LIST_KEY });
      });
    },
    rename(title: string) {
      if (!active) {
        return;
      }
      void run("saving", async () => {
        recordConversation(await assistantApi.update(active.id, { title }));
        await client.invalidateQueries({ queryKey: LIST_KEY });
      });
    },
    remove() {
      if (!active) {
        return;
      }
      void run("saving", async () => {
        await assistantApi.remove(active.id);
        if (currentConversation() === active.id) navigateToConversation("", true);
        await forgetConversation(client, active.id);
        await client.invalidateQueries({ queryKey: LIST_KEY });
      });
    },
    decide: (message: ChatMessage, decision: Decision, acknowledge: boolean) => {
      if (!active) {
        return;
      }
      void run("decision", async () => {
        await assistantApi.decide(active.id, message.id, decision, acknowledge);
        await client.invalidateQueries({ queryKey: historyKey(active.id) });
        if (decision === "confirm") {
          await onApplied();
        }
      });
    },
  };
}

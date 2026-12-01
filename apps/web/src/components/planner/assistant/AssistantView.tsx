"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PanelLeft, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { usePlannerLayout } from "@/hooks/planner/usePlannerLayout";
import { AssistantWelcome, ChatComposer } from "./ChatComposer";
import { ChatMessages } from "./ChatMessages";
import { ConversationSidebar } from "./ConversationSidebar";
import { useAssistantChat } from "@/hooks/assistant/useAssistantChat";

type Chat = ReturnType<typeof useAssistantChat>;

function ConversationHeader({
  chat,
  projects,
}: {
  chat: Chat;
  projects: { id: string; name: string }[];
}) {
  const [rename, setRename] = useState(false);
  function deleteCurrent() {
    if (window.confirm("Delete this conversation and its message history?")) {
      chat.remove();
    }
  }
  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eeeaf4] px-4 py-3 sm:px-6">
      <div className="flex min-w-0 items-center gap-1">
        {rename && chat.active ? (
          <form
            className="flex min-w-0 items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const title = new FormData(event.currentTarget).get("title");
              if (typeof title === "string" && title.trim()) {
                chat.rename(title.trim());
                setRename(false);
              }
            }}
          >
            <Input
              name="title"
              autoFocus
              maxLength={120}
              defaultValue={chat.active.title}
              aria-label="Conversation title"
            />
            <Button type="submit" size="sm">
              Save
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setRename(false);
              }}
            >
              Cancel
            </Button>
          </form>
        ) : (
          <>
            <p className="min-w-0 truncate text-sm font-semibold sm:max-w-70">
              {chat.active?.title ?? "Assistant"}
            </p>
            {chat.active && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Rename conversation"
                disabled={Boolean(chat.busy)}
                onClick={() => {
                  setRename(true);
                }}
              >
                <Pencil />
              </Button>
            )}
            {chat.active && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Delete conversation"
                disabled={Boolean(chat.busy)}
                onClick={deleteCurrent}
              >
                <Trash2 />
              </Button>
            )}
          </>
        )}
      </div>
      <select
        value={chat.projectId ?? ""}
        aria-label="Project context"
        disabled={Boolean(chat.busy) || Boolean(chat.conversationId && !chat.active)}
        className="min-w-0 max-w-full truncate rounded-md border bg-white px-2 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-primary sm:max-w-56"
        onChange={(event) => {
          chat.changeProject(event.target.value || null);
        }}
      >
        <option value="">No project selected</option>
        {projects.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </header>
  );
}

function displayedMessages(chat: Chat) {
  const history = chat.history.data?.pages.toReversed().flat() ?? [];
  const pending = chat.pending;
  return pending && !history.some(({ requestId }) => requestId === pending.requestId)
    ? [
        ...history,
        {
          id: pending.requestId,
          requestId: pending.requestId,
          content: pending.content,
          role: "USER" as const,
          messageType: "TEXT" as const,
          metadata: null,
        },
      ]
    : history;
}

interface ConversationBodyProps {
  chat: Chat;
  onSuggest: (text: string) => void;
}

function conversationStatus(chat: Chat) {
  const busy = Boolean(chat.busy);
  if (chat.conversationId && (chat.selected.isPending || chat.history.isLoading) && !busy) {
    return (
      <div className="min-h-0 flex-1">
        <p className="p-6 text-sm text-muted-foreground" role="status">
          Loading conversation…
        </p>
      </div>
    );
  }
  if (chat.selected.isError && !chat.active) {
    return (
      <div className="min-h-0 flex-1 space-y-2 p-6">
        <p role="alert" className="text-sm">
          {chat.selected.error.message}
        </p>
        <Button
          variant="outline"
          onClick={() => {
            void chat.selected.refetch();
          }}
        >
          Reload conversation
        </Button>
      </div>
    );
  }
  if (chat.history.isError && !busy) {
    return (
      <div className="min-h-0 flex-1">
        <Button
          className="m-4"
          variant="outline"
          onClick={() => {
            void chat.history.refetch();
          }}
        >
          Reload messages
        </Button>
      </div>
    );
  }
  return null;
}

function ConversationBody({ chat, onSuggest }: ConversationBodyProps) {
  const status = conversationStatus(chat);
  if (status) return status;
  const messages = displayedMessages(chat);
  const initial = !chat.busy && messages.length === 0;
  const busy = Boolean(chat.busy);
  return (
    <div className="min-h-0 flex-1 overflow-auto">
      {initial && <AssistantWelcome onChoose={onSuggest} />}
      {chat.history.hasNextPage && (
        <div className="flex justify-center pt-3">
          <Button
            variant="ghost"
            size="sm"
            disabled={chat.history.isFetchingNextPage || busy}
            onClick={() => {
              void chat.history.fetchNextPage();
            }}
          >
            Load earlier messages
          </Button>
        </div>
      )}
      <ChatMessages
        messages={messages}
        projectId={chat.projectId}
        busy={busy}
        sending={chat.busy === "sending"}
        tool={chat.tool}
        onDecision={chat.decide}
      />
    </div>
  );
}

interface ConversationComposerProps {
  chat: Chat;
  draft: string;
  setDraft: (text: string) => void;
}

function ConversationComposer({ chat, draft, setDraft }: ConversationComposerProps) {
  const busy = Boolean(chat.busy);
  return (
    <div className="mx-auto w-full max-w-3xl px-3 pb-3 sm:px-6 sm:pb-5">
      {!busy && (chat.error || chat.retryInput) && (
        <div className="mb-2 flex items-center gap-2 text-sm">
          {chat.error && (
            <span className="text-red-800" role="alert">
              {chat.error}
            </span>
          )}
          {!chat.error && <span>No reply yet. You can retry this message.</span>}
          {chat.retryInput && (
            <Button variant="outline" size="sm" disabled={busy} onClick={chat.retry}>
              Retry message
            </Button>
          )}
        </div>
      )}
      {chat.busy === "decision" && (
        <p role="status" className="pb-2 text-sm text-muted-foreground">
          Saving proposal decision…
        </p>
      )}
      <ChatComposer
        disabled={busy || Boolean(chat.conversationId && !chat.active)}
        draft={draft}
        onDraft={setDraft}
        onSend={(content) => {
          void chat.send(content);
        }}
      />
    </div>
  );
}

function AssistantScreen() {
  const { projects, refreshProjects } = usePlannerLayout();
  const chat = useAssistantChat(refreshProjects);
  const [draft, setDraftForConversation] = useState({ id: "", text: "" });
  const [historyOpen, setHistoryOpen] = useState(false);
  const busy = Boolean(chat.busy);
  const conversations = chat.conversations.data?.pages.flatMap(({ items }) => items) ?? [];
  function setDraft(text: string) {
    setDraftForConversation({ id: chat.conversationId, text });
  }
  function suggest(text: string) {
    setDraft(text);
    document.getElementById("assistant-message")?.focus();
  }
  return (
    <section className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-[#e9e7f2] bg-white lg:grid lg:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] lg:grid-rows-1 xl:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
      <div className="shrink-0 border-b border-[#e9e7f2] px-3 py-1.5 lg:hidden">
        <Button
          type="button"
          variant="ghost"
          aria-expanded={historyOpen}
          aria-controls="assistant-history"
          onClick={() => {
            setHistoryOpen((open) => !open);
          }}
        >
          <PanelLeft /> Conversation history
        </Button>
      </div>
      <div
        id="assistant-history"
        className={cn(
          "min-h-0 min-w-0 shrink-0 flex-col overflow-hidden border-[#e9e7f2] bg-[#faf9fd] lg:flex lg:max-h-none lg:border-r",
          historyOpen ? "flex max-h-[min(14rem,35dvh)] border-b lg:border-b-0" : "hidden",
        )}
      >
        <ConversationSidebar
          conversations={conversations}
          selected={chat.conversationId}
          disabled={busy}
          search={chat.search}
          loading={chat.conversations.isPending}
          hasMore={chat.conversations.hasNextPage}
          loadingMore={chat.conversations.isFetchingNextPage}
          onSearch={chat.setSearch}
          onMore={() => {
            void chat.conversations.fetchNextPage();
          }}
          onNew={() => {
            chat.newConversation();
            setDraft("");
            setHistoryOpen(false);
          }}
          onOpen={(id) => {
            chat.open(id);
            setDraft("");
            setHistoryOpen(false);
          }}
        />
        {chat.conversations.isError && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              void chat.conversations.refetch();
            }}
          >
            Reload conversations
          </Button>
        )}
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <ConversationHeader key={chat.active?.id ?? "new"} chat={chat} projects={projects} />
        <ConversationBody chat={chat} onSuggest={suggest} />
        <ConversationComposer
          chat={chat}
          draft={draft.id === chat.conversationId ? draft.text : ""}
          setDraft={setDraft}
        />
      </div>
    </section>
  );
}

export function AssistantView() {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <AssistantScreen />
    </QueryClientProvider>
  );
}

import { MessageSquare, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { Conversation } from "./assistant-api";

interface SidebarProps {
  conversations: Conversation[];
  selected?: string;
  disabled: boolean;
  search: string;
  loading: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  onSearch: (value: string) => void;
  onMore: () => void;
  onNew: () => void;
  onOpen: (id: string) => void;
}

export function ConversationSidebar({
  conversations,
  selected,
  disabled,
  search,
  loading,
  hasMore,
  loadingMore,
  onSearch,
  onMore,
  onNew,
  onOpen,
}: SidebarProps) {
  return (
    <aside
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-3 lg:gap-3 lg:p-4"
      aria-label="Conversation history"
    >
      <Button
        variant="outline"
        disabled={disabled}
        className="justify-start bg-white text-[#5e4eb2]"
        onClick={onNew}
      >
        <Plus /> New conversation
      </Button>
      <div className="relative shrink-0">
        <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
        <Input
          value={search}
          onChange={(event) => {
            onSearch(event.target.value);
          }}
          maxLength={160}
          placeholder="Search conversations"
          aria-label="Search conversations"
          className="bg-white pl-8"
        />
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1 overflow-y-auto">
        {loading && (
          <p className="p-2 text-xs text-muted-foreground" role="status">
            Loading conversations…
          </p>
        )}
        {!loading && conversations.length === 0 && (
          <p className="p-2 text-xs text-muted-foreground">
            {search ? "No conversations match." : "No conversations yet."}
          </p>
        )}
        {conversations.map((conversation) => (
          <button
            type="button"
            key={conversation.id}
            aria-current={selected === conversation.id ? "true" : undefined}
            disabled={disabled}
            onClick={() => {
              onOpen(conversation.id);
            }}
            className={cn(
              "flex w-full min-w-0 shrink-0 items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm hover:bg-[#f2eff9] focus-visible:outline-2 focus-visible:outline-primary",
              selected === conversation.id && "bg-[#ede8fa] font-medium text-[#5e4eb2]",
            )}
          >
            <MessageSquare className="size-4 shrink-0" />
            <span className="min-w-0">
              <span className="block truncate">{conversation.title}</span>
              {conversation.matchedInMessage && (
                <span className="block text-xs text-muted-foreground">Match in messages</span>
              )}
            </span>
          </button>
        ))}
        {hasMore && (
          <Button
            variant="ghost"
            size="sm"
            className="shrink-0"
            disabled={loadingMore}
            onClick={onMore}
          >
            {loadingMore ? "Loading…" : "Load more conversations"}
          </Button>
        )}
      </div>
    </aside>
  );
}

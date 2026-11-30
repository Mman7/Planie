import { useState } from "react";
import { MessageSquare, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { Conversation } from "./assistant-api";

interface SidebarProps {
  conversations: Conversation[];
  selected?: string;
  disabled: boolean;
  onNew: () => void;
  onOpen: (id: string) => void;
}

export function ConversationSidebar({
  conversations,
  selected,
  disabled,
  onNew,
  onOpen,
}: SidebarProps) {
  const [search, setSearch] = useState("");
  const filtered = conversations.filter(({ title }) =>
    title.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <aside
      className="flex min-h-0 flex-col gap-3 border-b border-[#e9e7f2] bg-[#faf9fd] p-3 lg:border-r lg:border-b-0 lg:p-4"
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
      <div className="relative">
        <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
        <Input
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
          }}
          placeholder="Search conversations"
          aria-label="Search conversations"
          className="bg-white pl-8"
        />
      </div>
      <div className="flex max-h-24 gap-1 overflow-auto lg:max-h-none lg:flex-col">
        {filtered.length === 0 && (
          <p className="p-2 text-xs text-muted-foreground">
            {search ? "No conversations match." : "No conversations yet."}
          </p>
        )}
        {filtered.map((conversation) => (
          <button
            type="button"
            key={conversation.id}
            aria-current={selected === conversation.id ? "true" : undefined}
            disabled={disabled}
            onClick={() => {
              onOpen(conversation.id);
            }}
            className={cn(
              "flex min-w-0 shrink-0 items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm hover:bg-[#f2eff9] focus-visible:outline-2 focus-visible:outline-primary lg:shrink",
              selected === conversation.id && "bg-[#ede8fa] font-medium text-[#5e4eb2]",
            )}
          >
            <MessageSquare className="size-4 shrink-0" />
            <span className="max-w-45 truncate lg:max-w-none">{conversation.title}</span>
          </button>
        ))}
      </div>
    </aside>
  );
}

import { useState } from "react";
import {
  ArrowUp,
  CalendarDays,
  ClipboardList,
  GitBranch,
  ListChecks,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const SUGGESTIONS = [
  { text: "Analyze my project.", icon: ClipboardList },
  { text: "Help me plan my work.", icon: ListChecks },
  { text: "Review my upcoming deadlines.", icon: CalendarDays },
  { text: "Break down a task.", icon: ListChecks },
  { text: "Identify project risks.", icon: ShieldAlert },
  { text: "Explain my task dependencies.", icon: GitBranch },
];

export function AssistantWelcome({ onChoose }: { onChoose: (text: string) => void }) {
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center px-4 py-7 text-center sm:py-14">
      <div className="mb-5 grid size-12 place-items-center rounded-xl bg-[#f0ecfb] text-[#7663c8]">
        <Sparkles className="size-6" />
      </div>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
        How can I help with your project?
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">Your AI project management assistant.</p>
      <div className="mt-6 grid w-full gap-2 sm:grid-cols-2">
        {SUGGESTIONS.map(({ text, icon: Icon }) => (
          <Button
            key={text}
            variant="outline"
            onClick={() => {
              onChoose(text);
            }}
            className="h-auto min-h-10 justify-start whitespace-normal bg-white py-2 text-left"
          >
            <Icon className="text-[#7663c8]" /> {text}
          </Button>
        ))}
      </div>
    </div>
  );
}

interface ComposerProps {
  disabled: boolean;
  draft: string;
  onDraft: (text: string) => void;
  onSend: (text: string) => void;
}

export function ChatComposer({ disabled, draft, onDraft, onSend }: ComposerProps) {
  const [composing, setComposing] = useState(false);
  function submit() {
    if (!draft.trim() || disabled) {
      return;
    }
    onSend(draft.trim());
    onDraft("");
  }
  return (
    <form
      className="flex items-end gap-2 rounded-xl border border-[#e6e2f1] bg-white p-2 focus-within:ring-2 focus-within:ring-[#7663c8]/40"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Textarea
        id="assistant-message"
        value={draft}
        maxLength={6000}
        rows={2}
        autoComplete="off"
        aria-label="Message Planie"
        placeholder="Ask about your project…"
        disabled={disabled}
        className="max-h-36 min-h-12 resize-none border-0 shadow-none focus-visible:ring-0"
        onChange={(event) => {
          onDraft(event.target.value);
        }}
        onCompositionStart={() => {
          setComposing(true);
        }}
        onCompositionEnd={() => {
          setComposing(false);
        }}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !composing &&
            !event.nativeEvent.isComposing
          ) {
            event.preventDefault();
            submit();
          }
        }}
      />
      <Button
        size="icon"
        type="submit"
        className="m-1 shrink-0 bg-[#6754b7] text-white hover:bg-[#57449d]"
        aria-label="Send message"
        disabled={disabled || !draft.trim()}
      >
        <ArrowUp />
      </Button>
    </form>
  );
}

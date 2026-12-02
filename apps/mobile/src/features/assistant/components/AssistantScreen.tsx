import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Pressable, Text, TextInput, View } from "react-native";
import { ScreenContainer } from "@/components/layout/ScreenContainer";
import { Badge, BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ScreenState } from "@/components/ui/ScreenState";
import { theme } from "@/constants/theme";
import { cn } from "@/lib/utils";
import { listProjects, type ProjectRecord } from "@/features/projects/services/projects";
import {
  createConversation,
  decideProposal,
  listConversations,
  listMessages,
  sendAssistantMessage,
  type ChatMessage,
} from "../services/assistant";

const SUGGESTED_PROMPTS = [
  "Analyze my project.",
  "Help me plan my work.",
  "Review my upcoming deadlines.",
  "Break down a task.",
  "Identify project risks.",
] as const;

function extractProposalId(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object") return null;
  const record = metadata as Record<string, unknown>;
  return typeof record.proposalId === "string" ? record.proposalId : null;
}

function isProposalPending(metadata: unknown): boolean {
  if (!metadata || typeof metadata !== "object") return false;
  const record = metadata as Record<string, unknown>;
  return record.status === "PENDING" || record.status === undefined;
}

function getMessageBadge(isUser: boolean, messageType: ChatMessage["messageType"]) {
  if (isUser) return { label: "You", tone: BadgeTone.Primary };
  if (messageType === "ERROR") return { label: "Error", tone: BadgeTone.Error };
  return { label: "Assistant", tone: BadgeTone.Success };
}

function MessageBubble({
  msg,
  activeId,
  decidePending,
  onDecide,
}: {
  msg: ChatMessage;
  activeId: string | null;
  decidePending: boolean;
  onDecide: (proposalId: string, decision: "confirm" | "reject") => void;
}) {
  const isUser = msg.role === "USER";
  const proposalId = msg.messageType === "ACTION_PROPOSAL" ? extractProposalId(msg.metadata) : null;
  const pendingProposal = proposalId !== null && isProposalPending(msg.metadata);
  const { label, tone } = getMessageBadge(isUser, msg.messageType);

  return (
    <Card className={cn(isUser ? "border-primary" : "bg-card")}>
      <View className="flex-row items-center justify-between">
        <Badge label={label} tone={tone} />
      </View>
      <Text className="text-[15px] leading-[22px] text-foreground">{msg.content}</Text>
      {pendingProposal && activeId ? (
        <View className="mt-1.5 flex-row gap-2">
          <View className="flex-1">
            <Button
              title="Confirm"
              disabled={decidePending}
              onPress={() => {
                onDecide(proposalId, "confirm");
              }}
            />
          </View>
          <View className="flex-1">
            <Button
              title="Reject"
              secondary
              disabled={decidePending}
              onPress={() => {
                onDecide(proposalId, "reject");
              }}
            />
          </View>
        </View>
      ) : null}
    </Card>
  );
}

function AssistantWelcome({
  projects,
  selectedProjectId,
  onCycleProject,
  onSelectPrompt,
}: {
  projects: ProjectRecord[];
  selectedProjectId: string | null;
  onCycleProject: () => void;
  onSelectPrompt: (prompt: string) => void;
}) {
  const selectedProject = projects.find((p) => p.id === selectedProjectId);
  return (
    <View className="items-center gap-2.5 pt-[18px]">
      <View className="mb-1 h-11 w-11 items-center justify-center rounded-xl bg-secondary">
        <Ionicons name="sparkles-outline" size={22} color={theme.colors.primary} />
      </View>
      <Text className="text-center text-2xl font-bold leading-[30px] text-foreground">
        How can I help with your project?
      </Text>
      <Text className="mb-2 text-center text-sm text-muted-foreground">
        Your AI project management assistant.
      </Text>

      <View className="w-full gap-2.5">
        <Pressable
          className="rounded-xl border border-border bg-card px-4 py-3.5"
          onPress={onCycleProject}
        >
          <Text className="text-[15px] font-medium text-foreground">
            {selectedProject ? `${selectedProject.name} ⌄` : "No project selected ⌄"}
          </Text>
        </Pressable>
        {SUGGESTED_PROMPTS.map((prompt) => (
          <Pressable
            key={prompt}
            className="rounded-xl border border-border bg-card px-4 py-3.5"
            onPress={() => {
              onSelectPrompt(prompt);
            }}
          >
            <Text className="text-[15px] font-medium text-foreground">{prompt}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

async function dispatchAssistantTurn(
  activeId: string | null,
  projectId: string | null,
  text: string,
  onCreated: (id: string) => void,
) {
  let targetId = activeId;
  if (!targetId) {
    const created = await createConversation({ title: text.slice(0, 40), projectId });
    targetId = created.id;
    onCreated(created.id);
  }
  const requestId = `req-${String(Date.now())}-${Math.random().toString(36).slice(2, 8)}`;
  return sendAssistantMessage(targetId, {
    requestId,
    content: text,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  });
}

function cycleNextProject(items: ProjectRecord[], currentId: string | null) {
  if (items.length === 0) return null;
  const idx = items.findIndex((p) => p.id === currentId);
  const nextIdx = idx + 1;
  return nextIdx < items.length ? items[nextIdx].id : null;
}

function AssistantComposer({
  draft,
  sending,
  onChangeDraft,
  onSend,
}: {
  draft: string;
  sending: boolean;
  onChangeDraft: (text: string) => void;
  onSend: () => void;
}) {
  return (
    <View className="mt-2 min-h-[48px] flex-row items-center gap-2 rounded-[14px] border border-border bg-card px-3.5">
      <TextInput
        placeholder="Ask about your project..."
        placeholderTextColor={theme.colors.muted}
        value={draft}
        onChangeText={onChangeDraft}
        className="flex-1 py-2.5 text-[15px] text-foreground"
        returnKeyType="send"
        onSubmitEditing={() => {
          if (draft.trim() && !sending) onSend();
        }}
      />
      {draft.trim() ? (
        <Pressable
          className="h-8 w-8 items-center justify-center rounded-full bg-primary"
          disabled={sending}
          onPress={onSend}
        >
          <Ionicons name="arrow-up" size={18} color={theme.colors.surface} />
        </Pressable>
      ) : null}
    </View>
  );
}

function AssistantBody({
  activeId,
  messagesPending,
  messagesError,
  messageItems,
  projects,
  selectedProjectId,
  decidePending,
  onRetry,
  onCycleProject,
  onSelectPrompt,
  onDecide,
}: {
  activeId: string | null;
  messagesPending: boolean;
  messagesError?: string;
  messageItems: ChatMessage[];
  projects: ProjectRecord[];
  selectedProjectId: string | null;
  decidePending: boolean;
  onRetry: () => void;
  onCycleProject: () => void;
  onSelectPrompt: (prompt: string) => void;
  onDecide: (proposalId: string, decision: "confirm" | "reject") => void;
}) {
  if (activeId && messagesPending) return <ScreenState message="Loading messages…" loading />;
  if (activeId && messagesError)
    return <ScreenState message={messagesError} error onRetry={onRetry} />;
  if (!activeId || messageItems.length === 0) {
    return (
      <AssistantWelcome
        projects={projects}
        selectedProjectId={selectedProjectId}
        onCycleProject={onCycleProject}
        onSelectPrompt={onSelectPrompt}
      />
    );
  }
  return (
    <View className="gap-2">
      {messageItems.map((msg) => (
        <MessageBubble
          key={msg.id}
          msg={msg}
          activeId={activeId}
          decidePending={decidePending}
          onDecide={onDecide}
        />
      ))}
    </View>
  );
}

export function AssistantScreen() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const projects = useQuery({
    queryKey: ["projects", "assistant"],
    queryFn: ({ signal }) => listProjects(1, signal),
    meta: { private: true },
  });
  const conversations = useQuery({
    queryKey: ["assistant", "conversations"],
    queryFn: ({ signal }) => listConversations("", signal),
    meta: { private: true },
  });

  const conversationItems = conversations.data ? conversations.data.items : [];
  const activeId = selectedId ?? (conversationItems[0] ? conversationItems[0].id : null);

  const messages = useQuery({
    queryKey: ["assistant", "messages", activeId],
    queryFn: ({ signal }) => listMessages(activeId ?? "", signal),
    enabled: Boolean(activeId),
    meta: { private: true },
  });

  const send = useMutation({
    mutationFn: (text: string) =>
      dispatchAssistantTurn(activeId, selectedProjectId, text, (id) => {
        setSelectedId(id);
        void queryClient.invalidateQueries({ queryKey: ["assistant", "conversations"] });
      }),
    onSuccess: () => {
      setDraft("");
      void queryClient.invalidateQueries({ queryKey: ["assistant", "messages", activeId] });
      void queryClient.invalidateQueries({ queryKey: ["assistant", "conversations"] });
    },
    onError: (err) => {
      Alert.alert("Assistant error", err.message);
    },
  });

  const decide = useMutation({
    mutationFn: ({
      proposalId,
      decision,
    }: {
      proposalId: string;
      decision: "confirm" | "reject";
    }) => decideProposal(activeId ?? "", proposalId, decision, true),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["assistant", "messages", activeId] });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (err) => {
      Alert.alert("Action failed", err.message);
    },
  });

  const projectItems = projects.data?.items ?? [];

  return (
    <ScreenContainer>
      <AssistantBody
        activeId={activeId}
        messagesPending={messages.isPending}
        messagesError={messages.error?.message}
        messageItems={messages.data ?? []}
        projects={projectItems}
        selectedProjectId={selectedProjectId}
        decidePending={decide.isPending}
        onRetry={() => {
          void messages.refetch();
        }}
        onCycleProject={() => {
          setSelectedProjectId((id) => cycleNextProject(projectItems, id));
        }}
        onSelectPrompt={(prompt) => {
          send.mutate(prompt);
        }}
        onDecide={(proposalId, decision) => {
          decide.mutate({ proposalId, decision });
        }}
      />
      <AssistantComposer
        draft={draft}
        sending={send.isPending}
        onChangeDraft={setDraft}
        onSend={() => {
          send.mutate(draft.trim());
        }}
      />
    </ScreenContainer>
  );
}

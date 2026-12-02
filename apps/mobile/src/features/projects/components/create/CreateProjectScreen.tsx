import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { ScreenContainer } from "@/components/layout/ScreenContainer";
import { Badge, BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { theme } from "@/constants/theme";
import {
  confirmProjectTransformation,
  createProject,
  generateProjectTransformation,
  rejectProjectTransformation,
  type ProjectTransformation,
} from "../../services/projects";

const EXAMPLES = ["Launch a podcast", "Redesign our website"];
const PROJECT_ROUTE = "/projects/[projectId]" as const;

function PlanReviewSection({
  projectId,
  proposal,
  onDone,
}: {
  projectId: string;
  proposal: ProjectTransformation;
  onDone: (route: "/projects/[projectId]" | "/projects/[projectId]/tasks") => void;
}) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<"confirm" | "reject" | null>(null);
  const [error, setError] = useState("");
  const proposed = proposal.proposedProject.project;

  async function confirmPlan() {
    setError("");
    setBusy("confirm");
    try {
      await confirmProjectTransformation(projectId, proposal.proposalId);
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      onDone("/projects/[projectId]/tasks");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to apply AI plan.");
    } finally {
      setBusy(null);
    }
  }

  async function skipPlan() {
    setBusy("reject");
    try {
      await rejectProjectTransformation(projectId, proposal.proposalId);
    } finally {
      setBusy(null);
      onDone(PROJECT_ROUTE);
    }
  }

  return (
    <ScreenContainer title="Review AI Plan">
      <Card>
        <Text className="text-lg font-bold text-foreground">{proposed.name}</Text>
        <Text className="text-[13px] text-muted-foreground">
          {`${String(proposed.phases.length)} phases · ${String(proposed.tasks.length)} tasks`}
        </Text>
      </Card>
      {proposed.phases.map((phase, idx) => {
        const phaseTasks = proposed.tasks.filter(
          (task) =>
            Boolean(phase.id && task.phaseId === phase.id) ||
            Boolean(phase.ref && task.phaseRef === phase.ref),
        );
        return (
          <Card key={phase.id ?? phase.ref ?? String(idx)}>
            <View className="flex-row items-center justify-between">
              <Text className="flex-1 text-[15px] font-semibold text-foreground">{phase.name}</Text>
              <Badge label={`${String(phaseTasks.length)} tasks`} tone={BadgeTone.Primary} />
            </View>
            {phaseTasks.map((task, taskIdx) => (
              <Text key={task.id ?? String(taskIdx)} className="text-[13px] text-foreground">
                {`• ${task.title} (${task.dueDate})`}
              </Text>
            ))}
          </Card>
        );
      })}
      {error ? <Text className="text-[13px] text-destructive">{error}</Text> : null}
      <View className="gap-2.5">
        <Button
          title={busy === "confirm" ? "Applying plan…" : "Apply AI Plan"}
          disabled={busy !== null}
          onPress={() => {
            void confirmPlan();
          }}
        />
        <Button
          title="Start with blank project"
          secondary
          disabled={busy !== null}
          onPress={() => {
            void skipPlan();
          }}
        />
      </View>
    </ScreenContainer>
  );
}

function buildInstruction(name: string, description: string) {
  return description || `Create a structured plan for ${name}.`;
}

export function CreateProjectScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState<"manual" | "ai" | null>(null);
  const [error, setError] = useState("");
  const [pendingPlan, setPendingPlan] = useState<{
    projectId: string;
    proposal: ProjectTransformation;
  } | null>(null);

  async function submit(withAI: boolean) {
    const trimmedDesc = description.trim();
    const trimmedName = name.trim() || trimmedDesc.slice(0, 60);
    if (!trimmedName) {
      setError("Enter a project name or description.");
      return;
    }
    setError("");
    setBusy(withAI ? "ai" : "manual");
    try {
      const created = await createProject({
        name: trimmedName,
        description: trimmedDesc || undefined,
      });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      if (!withAI) {
        router.replace({ pathname: PROJECT_ROUTE, params: { projectId: created.id } });
        return;
      }
      const proposal = await generateProjectTransformation(
        created.id,
        buildInstruction(trimmedName, trimmedDesc),
      );
      setPendingPlan({ projectId: created.id, proposal });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to create project.");
    } finally {
      setBusy(null);
    }
  }

  if (pendingPlan) {
    return (
      <PlanReviewSection
        projectId={pendingPlan.projectId}
        proposal={pendingPlan.proposal}
        onDone={(pathname) => {
          router.replace({ pathname, params: { projectId: pendingPlan.projectId } });
        }}
      />
    );
  }

  const canCreate = Boolean(name.trim() || description.trim());

  return (
    <ScreenContainer
      title="Create your project"
      subtitle="Describe it to generate a plan, or start blank."
    >
      <Card>
        <Text className="text-[15px] font-bold text-foreground">
          What are you planning to build?
        </Text>
        <TextInput
          placeholder="e.g. A mobile app for booking local fitness classes..."
          placeholderTextColor={theme.colors.muted}
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={4}
          textAlignVertical="top"
          className="min-h-[108px] rounded-[10px] border border-border p-3 text-[15px] text-foreground"
        />
        <Text className="text-xs text-muted-foreground">Try an example</Text>
        <View className="flex-row flex-wrap gap-2">
          {EXAMPLES.map((example) => (
            <Pressable
              key={example}
              className="rounded-[10px] border border-border bg-card px-3.5 py-2.5"
              onPress={() => {
                setDescription(example);
              }}
            >
              <Text className="text-[13px] font-medium text-foreground">{example}</Text>
            </Pressable>
          ))}
        </View>
      </Card>

      <TextInput
        placeholder="Project name (optional)"
        placeholderTextColor={theme.colors.muted}
        value={name}
        onChangeText={setName}
        className="min-h-[46px] rounded-[10px] border border-border bg-card px-3.5 text-[15px] text-foreground"
      />

      {error ? <Text className="text-[13px] text-destructive">{error}</Text> : null}

      <View className="gap-2.5">
        <Button
          title={busy === "manual" ? "Creating…" : "Create project without AI"}
          secondary
          disabled={busy !== null}
          onPress={() => {
            void submit(false);
          }}
        />
        <Button
          title={busy === "ai" ? "Generating AI plan…" : "Create with AI"}
          disabled={busy !== null || !canCreate}
          onPress={() => {
            void submit(true);
          }}
        />
      </View>
    </ScreenContainer>
  );
}

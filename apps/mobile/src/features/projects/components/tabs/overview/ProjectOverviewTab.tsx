import { Ionicons } from "@expo/vector-icons";
import { calculateProjectProgress, TaskStatus } from "@repo/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Pressable, View, type DimensionValue } from "react-native";
import { Badge, BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { MilestoneStatus } from "@/constants/enums";
import { colors } from "@/constants/theme";
import { cn } from "@/lib/utils";
import {
  createMilestone,
  deleteMilestone,
  updateMilestone,
  type ApiPhase,
  type ApiTask,
  type Milestone,
} from "../../../services/planning";
import type { ProjectRecord } from "../../../services/projects";

const DATE_FORMAT_OPT = "numeric" as const;

function formatShortDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: DATE_FORMAT_OPT, month: "short" });
}

function formatFullDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", {
    day: DATE_FORMAT_OPT,
    month: "short",
    year: DATE_FORMAT_OPT,
  });
}

function MilestoneForm({ projectId, onDone }: { projectId: string; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");

  const addM = useMutation({
    mutationFn: () =>
      createMilestone(projectId, {
        title: title.trim(),
        description: null,
        dueDate: dueDate.trim(),
      }),
    onSuccess: () => {
      setTitle("");
      setDueDate("");
      void queryClient.invalidateQueries({ queryKey: ["projects", "milestones", projectId] });
      onDone();
    },
    onError: (err) => {
      Alert.alert("Milestone error", err.message);
    },
  });

  return (
    <View className="gap-3 rounded-[10px] border border-border bg-background p-3">
      <View className="gap-1.5">
        <Label nativeID="milestone-title-label">Milestone title</Label>
        <Input
          aria-labelledby="milestone-title-label"
          placeholder="e.g. Beta launch"
          value={title}
          onChangeText={setTitle}
        />
      </View>
      <View className="gap-1.5">
        <Label nativeID="milestone-date-label">Due date (YYYY-MM-DD)</Label>
        <Input
          aria-labelledby="milestone-date-label"
          placeholder="2026-12-31"
          value={dueDate}
          onChangeText={setDueDate}
          autoCapitalize="none"
        />
      </View>
      <Button
        title={addM.isPending ? "Saving…" : "Save milestone"}
        size="sm"
        disabled={addM.isPending || !title.trim() || !dueDate.trim()}
        onPress={() => {
          addM.mutate();
        }}
      />
    </View>
  );
}

function MilestonesSection({
  projectId,
  milestones,
  canEdit,
}: {
  projectId: string;
  milestones: Milestone[];
  canEdit: boolean;
}) {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["projects", "milestones", projectId] });
  };

  const toggleM = useMutation({
    mutationFn: (m: Milestone) =>
      updateMilestone(projectId, m.id, {
        status:
          m.status === MilestoneStatus.Completed
            ? MilestoneStatus.Pending
            : MilestoneStatus.Completed,
      }),
    onSuccess: invalidate,
  });
  const removeM = useMutation({
    mutationFn: (id: string) => deleteMilestone(projectId, id),
    onSuccess: invalidate,
  });

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="text-base font-bold">Milestones</CardTitle>
        {canEdit ? (
          <Button
            variant="ghost"
            size="sm"
            className="px-2"
            onPress={() => {
              setAdding((v) => !v);
            }}
          >
            {adding ? null : <Ionicons name="add" size={14} color={colors.light.primary} />}
            <Text className="text-sm font-semibold text-primary">{adding ? "Cancel" : "Add"}</Text>
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="gap-2.5">
        {adding ? (
          <MilestoneForm
            projectId={projectId}
            onDone={() => {
              setAdding(false);
            }}
          />
        ) : null}
        {milestones.length === 0 ? (
          <Text variant="muted">No milestones yet.</Text>
        ) : (
          milestones.map((m, index) => (
            <View key={m.id} className="gap-2.5">
              {index > 0 ? <Separator /> : null}
              <View className="flex-row items-center justify-between gap-2.5 py-0.5">
                <Pressable
                  accessibilityRole="button"
                  className="flex-1 flex-row items-center gap-2.5"
                  disabled={!canEdit}
                  onPress={() => {
                    toggleM.mutate(m);
                  }}
                >
                  <Badge
                    label={m.status === MilestoneStatus.Completed ? "Done" : "Pending"}
                    tone={
                      m.status === MilestoneStatus.Completed ? BadgeTone.Success : BadgeTone.Warning
                    }
                  />
                  <View className="flex-1">
                    <Text className="text-[15px] font-semibold text-foreground">{m.title}</Text>
                    <Text className="text-xs text-muted-foreground">
                      {formatFullDate(m.dueDate)}
                    </Text>
                  </View>
                </Pressable>
                {canEdit ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9"
                    accessibilityLabel={`Delete ${m.title}`}
                    onPress={() => {
                      removeM.mutate(m.id);
                    }}
                  >
                    <Ionicons name="trash-outline" size={15} color={colors.light.destructive} />
                  </Button>
                ) : null}
              </View>
            </View>
          ))
        )}
      </CardContent>
    </Card>
  );
}

function ProjectHealthCard({ tasks, onOpenTasks }: { tasks: ApiTask[]; onOpenTasks: () => void }) {
  const today = new Date().toISOString().slice(0, 10);
  const progress = calculateProjectProgress(
    tasks.map((t) => ({
      id: t.id,
      projectId: t.projectId,
      phaseId: t.phaseId,
      status: t.status,
      startDate: t.startDate,
      dueDate: t.dueDate,
    })),
  );
  const completedCount = tasks.filter((t) => t.status === TaskStatus.Completed).length;
  const inProgressCount = tasks.filter((t) => t.status === TaskStatus.InProgress).length;
  const remainingCount = tasks.length - completedCount;
  const overdueCount = tasks.filter(
    (t) => t.status !== TaskStatus.Completed && Boolean(t.dueDate && t.dueDate < today),
  ).length;
  const nextDueTask = [...tasks]
    .filter((t) => t.status !== TaskStatus.Completed && t.dueDate)
    .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""))
    .at(0);

  const progressWidth = `${String(progress)}%` as DimensionValue;
  const healthTone = overdueCount > 0 ? BadgeTone.Warning : BadgeTone.Success;
  const healthLabel = overdueCount > 0 ? "• Needs attention" : "• On track";
  const dueStr = nextDueTask?.dueDate ?? null;
  const nextDueLabel = dueStr ? ` · Next due ${formatShortDate(dueStr)}` : "";

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <Text className="text-sm font-medium text-muted-foreground">Project health</Text>
        <Badge label={healthLabel} tone={healthTone} />
      </CardHeader>
      <CardContent className="gap-3">
        <View className="h-2 w-full overflow-hidden rounded-full bg-muted">
          <View className="h-full rounded-full bg-primary" style={{ width: progressWidth }} />
        </View>
        <Text className="text-[13px] text-muted-foreground">
          {`${String(completedCount)} of ${String(tasks.length)} tasks done${nextDueLabel}`}
        </Text>
        <View className="flex-row pt-1">
          <View className="flex-1 gap-0.5">
            <Text
              className={cn(
                "text-[26px] font-semibold",
                overdueCount > 0 ? "text-destructive" : "text-foreground",
              )}
            >
              {String(overdueCount)}
            </Text>
            <Text className="text-[13px] text-muted-foreground">Overdue</Text>
          </View>
          <View className="flex-1 gap-0.5">
            <Text className="text-[26px] font-semibold text-foreground">
              {String(inProgressCount)}
            </Text>
            <Text className="text-[13px] text-muted-foreground">In progress</Text>
          </View>
          <View className="flex-1 gap-0.5">
            <Text className="text-[26px] font-semibold text-foreground">
              {String(remainingCount)}
            </Text>
            <Text className="text-[13px] text-muted-foreground">Remaining</Text>
          </View>
        </View>
      </CardContent>
      <Separator className="mt-1" />
      <CardFooter className="justify-end pt-1">
        <Button variant="ghost" size="sm" className="px-1" onPress={onOpenTasks}>
          <Text className="text-sm font-semibold text-primary">View tasks</Text>
          <Ionicons name="arrow-forward" size={15} color={colors.light.primary} />
        </Button>
      </CardFooter>
    </Card>
  );
}

export function ProjectOverviewTab({
  project,
  phases,
  tasks,
  milestones,
  canEdit,
  onOpenTasks,
}: {
  project: ProjectRecord;
  phases: ApiPhase[];
  tasks: ApiTask[];
  milestones: Milestone[];
  canEdit: boolean;
  onOpenTasks: () => void;
}) {
  return (
    <View className="gap-3.5">
      <ProjectHealthCard tasks={tasks} onOpenTasks={onOpenTasks} />

      <Card>
        <CardHeader>
          <CardTitle className="text-base font-bold">Project details</CardTitle>
        </CardHeader>
        <CardContent className="gap-2.5">
          <View className="flex-row items-center justify-between py-0.5">
            <Text className="text-sm text-muted-foreground">Start date</Text>
            <Text className="text-sm font-medium text-foreground">
              {formatFullDate(project.startDate)}
            </Text>
          </View>
          <Separator />
          <View className="flex-row items-center justify-between py-0.5">
            <Text className="text-sm text-muted-foreground">Target date</Text>
            <Text className="text-sm font-medium text-foreground">
              {formatFullDate(project.dueDate)}
            </Text>
          </View>
          <Separator />
          <View className="flex-row items-center justify-between py-0.5">
            <Text className="text-sm text-muted-foreground">Phases</Text>
            <Text className="text-sm font-medium text-foreground">{String(phases.length)}</Text>
          </View>
        </CardContent>
      </Card>

      <MilestonesSection projectId={project.id} milestones={milestones} canEdit={canEdit} />
    </View>
  );
}

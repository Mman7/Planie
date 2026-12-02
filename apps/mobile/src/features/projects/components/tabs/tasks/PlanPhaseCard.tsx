import { TaskStatus } from "@repo/shared";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { Badge, BadgeTone } from "@/components/ui/Badge";
import { theme } from "@/constants/theme";
import { cn } from "@/lib/utils";
import { useState } from "react";
import type { ApiPhase, ApiTask } from "../../../services/planning";
import { formatShortDate, PlanTaskRow } from "./PlanTaskRow";

enum PhaseBadgeLabel {
  NotStarted = "Not started",
  InProgress = "In progress",
  Completed = "Completed",
}

function getPhaseBadge(tasks: ApiTask[]) {
  if (tasks.length === 0) return { label: PhaseBadgeLabel.NotStarted, tone: BadgeTone.Neutral };
  const done = tasks.filter((t) => t.status === TaskStatus.Completed).length;
  if (done === tasks.length) return { label: PhaseBadgeLabel.Completed, tone: BadgeTone.Success };
  const active = tasks.some((t) => t.status !== TaskStatus.Todo);
  if (active) return { label: PhaseBadgeLabel.InProgress, tone: BadgeTone.Primary };
  return { label: PhaseBadgeLabel.NotStarted, tone: BadgeTone.Neutral };
}

function formatPhaseDateRange(phase: ApiPhase | null) {
  if (!phase) return null;
  const start = formatShortDate(phase.startDate);
  const end = formatShortDate(phase.dueDate ?? phase.endDate);
  if (!start && !end) return null;
  return `${start || "—"} – ${end || "—"}`;
}

export interface PlanPhaseCardProps {
  projectId: string;
  phase: ApiPhase | null;
  tasks: ApiTask[];
  blockedTaskIds: Set<string>;
  canEdit: boolean;
  isActive?: boolean;
  onDrag?: () => void;
  onStartAdd: () => void;
  onDeletePhase?: () => void;
  onStepTask: (task: ApiTask, direction: -1 | 1) => void;
  onMoveTask: (task: ApiTask) => void;
}

function PhaseHeaderActions({
  canEdit,
  onStartAdd,
  onDeletePhase,
}: {
  canEdit: boolean;
  onStartAdd: () => void;
  onDeletePhase?: () => void;
}) {
  if (!canEdit) return null;
  return (
    <View className="flex-row items-center gap-2.5">
      <Pressable onPress={onStartAdd} accessibilityRole="button" accessibilityLabel="Add task">
        <Text className="text-[13px] font-semibold text-primary">+ Task</Text>
      </Pressable>
      {onDeletePhase ? (
        <Pressable
          onPress={onDeletePhase}
          accessibilityRole="button"
          accessibilityLabel="Delete phase"
        >
          <Text className="text-[13px] font-semibold text-destructive">Delete</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function PhaseDragHandle({ phaseName, onDrag }: { phaseName: string; onDrag?: () => void }) {
  if (!onDrag) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Reorder phase ${phaseName}`}
      accessibilityHint="Press and hold, then drag to move this phase"
      onLongPress={onDrag}
      delayLongPress={150}
      hitSlop={8}
      className="p-0.5"
    >
      <Ionicons name="reorder-three-outline" size={22} color={theme.colors.muted} />
    </Pressable>
  );
}

function PhaseContent({
  expanded,
  tasks,
  projectId,
  blockedTaskIds,
  canEdit,
  onStepTask,
  onMoveTask,
}: {
  expanded: boolean;
  tasks: ApiTask[];
  projectId: string;
  blockedTaskIds: Set<string>;
  canEdit: boolean;
  onStepTask: (task: ApiTask, direction: -1 | 1) => void;
  onMoveTask: (task: ApiTask) => void;
}) {
  if (!expanded) return null;
  return (
    <>
      {tasks.length === 0 ? (
        <Text className="px-4 pb-3.5 text-[13px] text-muted-foreground">No tasks yet.</Text>
      ) : (
        tasks.map((task, index) => (
          <PlanTaskRow
            key={task.id}
            projectId={projectId}
            task={task}
            isBlocked={blockedTaskIds.has(task.id)}
            canEdit={canEdit}
            isFirst={index === 0}
            isLast={index === tasks.length - 1}
            onStep={(direction) => {
              onStepTask(task, direction);
            }}
            onMove={() => {
              onMoveTask(task);
            }}
          />
        ))
      )}
    </>
  );
}

export function PlanPhaseCard({
  projectId,
  phase,
  tasks,
  blockedTaskIds,
  canEdit,
  isActive,
  onDrag,
  onStartAdd,
  onDeletePhase,
  onStepTask,
  onMoveTask,
}: PlanPhaseCardProps) {
  const title = phase ? phase.name : "Unassigned";
  const badge = getPhaseBadge(tasks);
  const dateRange = formatPhaseDateRange(phase);
  const startsCollapsed =
    phase !== null &&
    tasks.length > 0 &&
    tasks.every((task) => task.status === TaskStatus.Completed);
  const [expanded, setExpanded] = useState(!startsCollapsed);

  return (
    <View
      className={cn(
        "mb-3.5 overflow-hidden rounded-[14px] border border-border bg-card",
        isActive && "border-primary opacity-90",
      )}
    >
      <View className="gap-1 px-4 py-3.5">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-1 flex-row items-center gap-1.5">
            <PhaseDragHandle phaseName={title} onDrag={canEdit ? onDrag : undefined} />
            <Pressable
              className="flex-1 flex-row flex-wrap items-center gap-2"
              onPress={() => {
                setExpanded((value) => !value);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${expanded ? "Collapse" : "Expand"} ${title}`}
              accessibilityState={{ expanded }}
            >
              <Ionicons
                name={expanded ? "chevron-down" : "chevron-forward"}
                size={16}
                color={theme.colors.muted}
              />
              <Text className="text-base font-bold text-foreground">{title}</Text>
              <Badge label={badge.label} tone={badge.tone} />
            </Pressable>
          </View>
          <PhaseHeaderActions
            canEdit={canEdit}
            onStartAdd={onStartAdd}
            onDeletePhase={onDeletePhase}
          />
        </View>
        {dateRange ? <Text className="text-[13px] text-muted-foreground">{dateRange}</Text> : null}
      </View>

      <PhaseContent
        expanded={expanded}
        tasks={tasks}
        projectId={projectId}
        blockedTaskIds={blockedTaskIds}
        canEdit={canEdit}
        onStepTask={onStepTask}
        onMoveTask={onMoveTask}
      />
    </View>
  );
}

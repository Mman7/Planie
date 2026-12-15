import { TaskStatus } from "@repo/shared";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Pressable, Text, TextInput, View } from "react-native";
import { ActionBottomSheet, type ActionBottomSheetItem } from "@/components/ui/ActionBottomSheet";
import { Badge, BadgeTone } from "@/components/ui/Badge";
import { theme } from "@/constants/theme";
import { cn } from "@/lib/utils";
import { useState } from "react";
import type { ApiPhase, ApiTask } from "../../../services/planning";
import { formatShortDate, PlanTaskRow } from "./PlanTaskRow";
import { TimelineIndicator, type TimelineStatus } from "./TimelineIndicator";

enum PhaseBadgeLabel {
  NotStarted = "Not started",
  InProgress = "In progress",
  Completed = "Completed",
}

function getPhaseBadge(tasks: ApiTask[]): {
  label: PhaseBadgeLabel;
  tone: BadgeTone;
  timelineStatus: TimelineStatus;
} {
  if (tasks.length === 0) {
    return {
      label: PhaseBadgeLabel.NotStarted,
      tone: BadgeTone.Neutral,
      timelineStatus: "not_started",
    };
  }
  const done = tasks.filter((t) => t.status === TaskStatus.Completed).length;
  if (done === tasks.length) {
    return {
      label: PhaseBadgeLabel.Completed,
      tone: BadgeTone.Success,
      timelineStatus: "completed",
    };
  }
  const active = tasks.some((t) => t.status !== TaskStatus.Todo);
  if (active) {
    return {
      label: PhaseBadgeLabel.InProgress,
      tone: BadgeTone.Primary,
      timelineStatus: "in_progress",
    };
  }
  return {
    label: PhaseBadgeLabel.NotStarted,
    tone: BadgeTone.Neutral,
    timelineStatus: "not_started",
  };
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
  phaseNumber?: number;
  isFirstPhase?: boolean;
  isLastPhase?: boolean;
  tasks: ApiTask[];
  blockedTaskIds: Set<string>;
  canEdit: boolean;
  isActive?: boolean;
  onDrag?: () => void;
  onStartAdd: () => void;
  onQuickAddTask?: (title: string) => void;
  isQuickAdding?: boolean;
  onToggleTask?: (task: ApiTask, completed: boolean) => void;
  onStepPhase?: (direction: -1 | 1) => void;
  onDeletePhase?: () => void;
  onStepTask: (task: ApiTask, direction: -1 | 1) => void;
  onMoveTask: (task: ApiTask) => void;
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
      <MaterialCommunityIcons name="drag-vertical" size={18} color={theme.colors.muted} />
    </Pressable>
  );
}

function InlineAddTaskRow({
  isPending,
  onAdd,
}: {
  isPending?: boolean;
  onAdd: (title: string) => void;
}) {
  const [text, setText] = useState("");

  const submit = () => {
    const trimmed = text.trim();
    if (!trimmed || isPending) return;
    onAdd(trimmed);
    setText("");
  };

  return (
    <View className="flex-row items-center gap-2 border-t border-border px-3.5 py-2.5">
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="Add a task"
        placeholderTextColor={theme.colors.muted}
        returnKeyType="done"
        onSubmitEditing={submit}
        className="flex-1 rounded-xl border border-border bg-muted/20 px-3.5 py-2 text-[14px] text-foreground"
      />
      <Pressable
        onPress={submit}
        disabled={!text.trim() || isPending}
        accessibilityRole="button"
        accessibilityLabel="Add task"
        className={cn(
          "rounded-xl border border-border bg-card px-4 py-2",
          (!text.trim() || isPending) && "opacity-50",
        )}
      >
        <Text className="text-[14px] font-semibold text-foreground">Add</Text>
      </Pressable>
    </View>
  );
}

function buildPhaseMenuItems({
  isFirstPhase,
  isLastPhase,
  onStartAdd,
  onStepPhase,
  onDeletePhase,
}: {
  isFirstPhase?: boolean;
  isLastPhase?: boolean;
  onStartAdd: () => void;
  onStepPhase?: (direction: -1 | 1) => void;
  onDeletePhase?: () => void;
}): ActionBottomSheetItem[] {
  const items: ActionBottomSheetItem[] = [
    { label: "Add a task", icon: "add-circle-outline", onPress: onStartAdd },
  ];

  if (onStepPhase) {
    items.push(
      {
        label: "Move phase up",
        icon: "arrow-up-outline",
        disabled: isFirstPhase,
        onPress: () => {
          onStepPhase(-1);
        },
      },
      {
        label: "Move phase down",
        icon: "arrow-down-outline",
        disabled: isLastPhase,
        onPress: () => {
          onStepPhase(1);
        },
      },
    );
  }

  if (onDeletePhase) {
    items.push({
      label: "Delete phase",
      icon: "trash-outline",
      destructive: true,
      onPress: onDeletePhase,
    });
  }

  return items;
}

function PhaseHeader({
  title,
  expanded,
  badge,
  dateRange,
  doneCount,
  totalCount,
  progressPct,
  canEdit,
  onDrag,
  onToggleExpand,
  onOpenMenu,
}: {
  title: string;
  expanded: boolean;
  badge: { label: PhaseBadgeLabel; tone: BadgeTone };
  dateRange: string | null;
  doneCount: number;
  totalCount: number;
  progressPct: number;
  canEdit: boolean;
  onDrag?: () => void;
  onToggleExpand: () => void;
  onOpenMenu: () => void;
}) {
  return (
    <>
      <View className="px-3.5 py-3">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-1 flex-row items-center gap-1">
            <PhaseDragHandle phaseName={title} onDrag={canEdit ? onDrag : undefined} />
            <Pressable
              className="flex-1 flex-row items-center gap-1.5"
              onPress={onToggleExpand}
              accessibilityRole="button"
              accessibilityLabel={`${expanded ? "Collapse" : "Expand"} ${title}`}
              accessibilityState={{ expanded }}
            >
              <Ionicons
                name={expanded ? "chevron-down" : "chevron-forward"}
                size={16}
                color={theme.colors.muted}
              />
              <Text className="flex-1 text-[15px] font-bold text-foreground" numberOfLines={2}>
                {title}
              </Text>
            </Pressable>
          </View>
          {canEdit ? (
            <Pressable
              onPress={onOpenMenu}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Phase options for ${title}`}
              className="p-1"
            >
              <Ionicons name="ellipsis-horizontal" size={18} color={theme.colors.muted} />
            </Pressable>
          ) : null}
        </View>

        <View className="mt-1.5 flex-row flex-wrap items-center gap-2 pl-6">
          <Badge label={badge.label} tone={badge.tone} />
          {dateRange ? (
            <Text className="text-[12px] text-muted-foreground">{dateRange}</Text>
          ) : null}
          <Text className="text-[12px] text-muted-foreground">
            {doneCount}/{totalCount} {totalCount === 1 ? "task" : "tasks"}
          </Text>
        </View>
      </View>

      {progressPct > 0 ? (
        <View className="h-[3px] w-full bg-border/40">
          <View
            className={cn(
              "h-full",
              badge.label === PhaseBadgeLabel.Completed ? "bg-[#118A54]" : "bg-primary",
            )}
            style={{ width: `${String(progressPct)}%` as `${number}%` }}
          />
        </View>
      ) : null}
    </>
  );
}

function PhaseTaskList({
  tasks,
  projectId,
  blockedTaskIds,
  canEdit,
  isQuickAdding,
  onToggleTask,
  onStepTask,
  onMoveTask,
  onQuickAddTask,
}: {
  tasks: ApiTask[];
  projectId: string;
  blockedTaskIds: Set<string>;
  canEdit: boolean;
  isQuickAdding?: boolean;
  onToggleTask?: (task: ApiTask, completed: boolean) => void;
  onStepTask: (task: ApiTask, direction: -1 | 1) => void;
  onMoveTask: (task: ApiTask) => void;
  onQuickAddTask?: (title: string) => void;
}) {
  return (
    <>
      {tasks.length === 0 ? (
        <Text className="border-t border-border px-4 py-3 text-[13px] text-muted-foreground">
          No tasks yet.
        </Text>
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
            onToggle={
              onToggleTask
                ? (completed) => {
                  onToggleTask(task, completed);
                }
                : undefined
            }
            onStep={(direction) => {
              onStepTask(task, direction);
            }}
            onMove={() => {
              onMoveTask(task);
            }}
          />
        ))
      )}
      {canEdit && onQuickAddTask ? (
        <InlineAddTaskRow isPending={isQuickAdding} onAdd={onQuickAddTask} />
      ) : null}
    </>
  );
}

export function PlanPhaseCard({
  projectId,
  phase,
  phaseNumber,
  isFirstPhase,
  isLastPhase,
  tasks,
  blockedTaskIds,
  canEdit,
  isActive,
  onDrag,
  onStartAdd,
  onQuickAddTask,
  isQuickAdding,
  onToggleTask,
  onStepPhase,
  onDeletePhase,
  onStepTask,
  onMoveTask,
}: PlanPhaseCardProps) {
  const title = phase ? phase.name : "Unassigned";
  const badge = getPhaseBadge(tasks);
  const dateRange = formatPhaseDateRange(phase);
  const doneCount = tasks.filter((t) => t.status === TaskStatus.Completed).length;
  const progressPct = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0;
  const startsCollapsed =
    phase !== null &&
    tasks.length > 0 &&
    tasks.every((task) => task.status === TaskStatus.Completed);
  const [expanded, setExpanded] = useState(!startsCollapsed);
  const [menuOpen, setMenuOpen] = useState(false);

  const menuItems = buildPhaseMenuItems({
    isFirstPhase,
    isLastPhase,
    onStartAdd,
    onStepPhase,
    onDeletePhase,
  });

  const phaseSubtitle = [
    badge.label,
    dateRange,
    `${String(doneCount)}/${String(tasks.length)} ${tasks.length === 1 ? "task" : "tasks"}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View className="flex-row items-stretch">
      <TimelineIndicator
        phaseNumber={phaseNumber}
        status={badge.timelineStatus}
        isLastPhase={isLastPhase}
      />

      <View
        className={cn(
          "mb-3.5 flex-1 overflow-hidden rounded-[14px] border border-border bg-card",
          isActive && "border-primary opacity-90",
        )}
      >
        <PhaseHeader
          title={title}
          expanded={expanded}
          badge={badge}
          dateRange={dateRange}
          doneCount={doneCount}
          totalCount={tasks.length}
          progressPct={progressPct}
          canEdit={canEdit}
          onDrag={onDrag}
          onToggleExpand={() => {
            setExpanded((value) => !value);
          }}
          onOpenMenu={() => {
            setMenuOpen(true);
          }}
        />

        {expanded ? (
          <PhaseTaskList
            tasks={tasks}
            projectId={projectId}
            blockedTaskIds={blockedTaskIds}
            canEdit={canEdit}
            isQuickAdding={isQuickAdding}
            onToggleTask={onToggleTask}
            onStepTask={onStepTask}
            onMoveTask={onMoveTask}
            onQuickAddTask={onQuickAddTask}
          />
        ) : null}
      </View>

      <ActionBottomSheet
        visible={menuOpen}
        title={title}
        subtitle={phaseSubtitle}
        items={menuItems}
        onClose={() => {
          setMenuOpen(false);
        }}
      />
    </View>
  );
}

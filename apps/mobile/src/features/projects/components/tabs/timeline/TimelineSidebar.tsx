import { Ionicons } from "@expo/vector-icons";
import { Priority, calculatePhaseProgress } from "@repo/shared";
import { Pressable, Text, View } from "react-native";
import { colors } from "@/constants/theme";
import { cn } from "@/lib/utils";
import type { TimelineDisplayRow } from "./timeline.types";

export const TIMELINE_ROW_HEIGHT = 52;
export const TIMELINE_HEADER_HEIGHT = 48;

function PriorityDot({ priority }: { priority: Priority }) {
  const color: Record<Priority, string> = {
    [Priority.Low]: "#9A96AA",
    [Priority.Medium]: "#D48B24",
    [Priority.High]: "#C65A46",
    [Priority.Urgent]: "#B42335",
  };
  return <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color[priority] }} />;
}

function PhaseSidebarRow({
  row,
  compact,
  onToggle,
}: {
  row: Extract<TimelineDisplayRow, { kind: "phase" }>;
  compact: boolean;
  onToggle: () => void;
}) {
  const progress = row.phase ? calculatePhaseProgress(row.phase.id, row.tasks) : 0;
  const progressWidth = `${String(progress)}%` as `${number}%`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${row.collapsed ? "Expand" : "Collapse"} ${row.name}`}
      className="justify-center border-b border-border bg-[#FAF9FC] px-2"
      style={{ height: TIMELINE_ROW_HEIGHT }}
      onPress={onToggle}
    >
      <View className="flex-row items-center gap-1.5">
        <Ionicons
          name={row.collapsed ? "chevron-forward" : "chevron-down"}
          size={13}
          color={colors.light.mutedForeground}
        />
        <Text className="flex-1 text-[12px] font-bold text-foreground" numberOfLines={1}>
          {row.name}
        </Text>
      </View>
      {!compact ? (
        <>
          <View className="ml-[19px] mt-1.5 h-1 overflow-hidden rounded-full bg-border">
            <View className="h-1 rounded-full bg-primary" style={{ width: progressWidth }} />
          </View>
          <Text className="ml-[19px] mt-0.5 text-[9px] text-muted-foreground">
            {`${String(progress)}% · ${String(row.tasks.length)} tasks`}
          </Text>
        </>
      ) : null}
    </Pressable>
  );
}

function TaskSidebarRow({
  row,
  compact,
  onSelect,
}: {
  row: Extract<TimelineDisplayRow, { kind: "task" }>;
  compact: boolean;
  onSelect: () => void;
}) {
  const unscheduled = !row.task.startDate || !row.task.dueDate;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${row.task.title}`}
      className="justify-center border-b border-border bg-card px-2"
      style={{ height: TIMELINE_ROW_HEIGHT }}
      onPress={onSelect}
    >
      <Text className="text-[12px] font-medium text-foreground" numberOfLines={compact ? 1 : 2}>
        {row.task.title}
      </Text>
      <View className="mt-1 flex-row items-center gap-1.5">
        <View
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            unscheduled ? "bg-muted-foreground" : "bg-primary",
          )}
        />
        <PriorityDot priority={row.task.priority} />
        {!compact ? (
          <Text className="text-[9px] text-muted-foreground" numberOfLines={1}>
            {unscheduled ? "Needs dates" : row.task.status.replaceAll("_", " ").toLowerCase()}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export function TimelineSidebar({
  rows,
  width,
  compact,
  onTogglePhase,
  onTaskSelect,
}: {
  rows: TimelineDisplayRow[];
  width: number;
  compact: boolean;
  onTogglePhase: (phaseId: string) => void;
  onTaskSelect: (taskId: string) => void;
}) {
  return (
    <View style={{ width }}>
      <View
        className="justify-center border-b border-r border-border bg-[#FAF9FC] px-2"
        style={{ height: TIMELINE_HEADER_HEIGHT }}
      >
        <Text className="text-[11px] font-bold uppercase text-muted-foreground">
          Phases & tasks
        </Text>
      </View>
      {rows.map((row) =>
        row.kind === "phase" ? (
          <PhaseSidebarRow
            key={row.key}
            row={row}
            compact={compact}
            onToggle={() => {
              onTogglePhase(row.key);
            }}
          />
        ) : (
          <TaskSidebarRow
            key={row.key}
            row={row}
            compact={compact}
            onSelect={() => {
              onTaskSelect(row.task.id);
            }}
          />
        ),
      )}
    </View>
  );
}

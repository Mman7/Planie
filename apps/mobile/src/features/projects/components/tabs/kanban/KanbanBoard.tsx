import { Ionicons } from "@expo/vector-icons";
import { TaskStatus } from "@repo/shared";
import type { RefObject } from "react";
import { Pressable, ScrollView, Text, TextInput, View, type ViewStyle } from "react-native";
import Animated, { type AnimatedStyle } from "react-native-reanimated";
import { Button } from "@/components/ui/Button";
import { taskStatusColors, theme } from "@/constants/theme";
import { cn } from "@/lib/utils";
import type { ApiPhase, ApiTask } from "../../../services/planning";
import { KanbanTaskCard } from "./KanbanTaskCard";
import {
  KANBAN_COLUMN_GAP,
  KANBAN_COLUMN_WIDTH,
  KANBAN_STATUSES,
  statusLabel,
} from "./kanban-utils";

export interface KanbanSummaryValues {
  total: number;
  completed: number;
  inProgress: number;
  overdue: number;
}

function KanbanToolbar({
  taskCount,
  canEdit,
  activeFilterCount,
  onSearch,
  onControls,
  onAdd,
}: {
  taskCount: number;
  canEdit: boolean;
  activeFilterCount: number;
  onSearch: () => void;
  onControls: () => void;
  onAdd: () => void;
}) {
  return (
    <View className="flex-row items-center gap-2">
      <View className="min-w-0 flex-1">
        <Text className="text-base font-bold text-foreground">Project board</Text>
        <Text className="text-xs text-muted-foreground">{`${String(taskCount)} tasks`}</Text>
      </View>
      <Button variant="outline" size="icon" accessibilityLabel="Search tasks" onPress={onSearch}>
        <Ionicons name="search" size={18} color={theme.colors.text} />
      </Button>
      <Button
        variant="outline"
        size="icon"
        accessibilityLabel="Filter and sort tasks"
        onPress={onControls}
      >
        <Ionicons name="options-outline" size={19} color={theme.colors.text} />
        {activeFilterCount > 0 ? (
          <View className="absolute -right-1 -top-1 h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1">
            <Text className="text-[10px] font-bold text-primary-foreground">
              {String(activeFilterCount)}
            </Text>
          </View>
        ) : null}
      </Button>
      {canEdit ? (
        <Button size="icon" accessibilityLabel="Add task" onPress={onAdd}>
          <Ionicons name="add" size={21} color="white" />
        </Button>
      ) : null}
    </View>
  );
}

function KanbanSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <View className="flex-row items-center gap-2 rounded-[10px] border border-border bg-card px-3">
      <Ionicons name="search" size={17} color={theme.colors.muted} />
      <TextInput
        autoFocus
        value={value}
        onChangeText={onChange}
        placeholder="Search tasks"
        accessibilityLabel="Search tasks"
        returnKeyType="search"
        className="h-11 flex-1 text-[15px] text-foreground"
      />
      {value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          onPress={() => {
            onChange("");
          }}
        >
          <Ionicons name="close-circle" size={18} color={theme.colors.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

function KanbanSummary({ summary }: { summary: KanbanSummaryValues }) {
  const items = [
    { label: "Total", value: summary.total },
    { label: "Active", value: summary.inProgress },
    { label: "Done", value: summary.completed },
    { label: "Overdue", value: summary.overdue },
  ];
  return (
    <View className="flex-row divide-x divide-border rounded-lg border border-border bg-card py-2">
      {items.map((item) => (
        <View key={item.label} className="flex-1 items-center px-1">
          <Text className="text-base font-bold text-foreground">{String(item.value)}</Text>
          <Text className="text-[10px] font-medium text-muted-foreground">{item.label}</Text>
        </View>
      ))}
    </View>
  );
}

interface ColumnProps {
  status: TaskStatus;
  tasks: ApiTask[];
  phases: Map<string, ApiPhase>;
  blockedTaskIds: Set<string>;
  today: string;
  canEdit: boolean;
  draggingTask: ApiTask | null;
  targetStatus: TaskStatus | null;
  onAdd: (status: TaskStatus) => void;
  onOpen: (taskId: string) => void;
  onDragStart: (taskId: string, x: number, y: number) => void;
  onDragMove: (x: number, y: number) => void;
  onDragEnd: (x: number, y: number) => void;
  onDragCancel: () => void;
  onCardLayout: (taskId: string, y: number, height: number) => void;
}

function KanbanColumn({
  status,
  tasks,
  phases,
  blockedTaskIds,
  today,
  canEdit,
  draggingTask,
  targetStatus,
  onAdd,
  ...cardActions
}: ColumnProps) {
  const color = taskStatusColors[status];
  const isTarget = targetStatus === status && draggingTask?.status !== status;
  return (
    <View
      style={{ width: KANBAN_COLUMN_WIDTH }}
      className={cn(
        "gap-2 rounded-lg border bg-muted/30 p-2.5",
        isTarget ? "border-2 border-primary" : "border-border",
      )}
    >
      <View className="flex-row items-center gap-2 px-1 py-1">
        <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color.foreground }} />
        <Text className="flex-1 text-[14px] font-bold text-foreground">{statusLabel(status)}</Text>
        <View className="min-w-6 items-center rounded-full bg-card px-1.5 py-0.5">
          <Text className="text-xs font-bold text-muted-foreground">{String(tasks.length)}</Text>
        </View>
        {canEdit ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Add task to ${statusLabel(status)}`}
            onPress={() => {
              onAdd(status);
            }}
          >
            <Ionicons name="add" size={20} color={color.foreground} />
          </Pressable>
        ) : null}
      </View>
      <View
        className={cn(
          "gap-2",
          tasks.length === 0 &&
            "min-h-28 justify-center rounded-lg border border-dashed border-border p-4",
        )}
      >
        {tasks.length === 0 ? (
          <Text className="text-center text-xs text-muted-foreground">
            {isTarget ? "Release to move task here" : "No matching tasks"}
          </Text>
        ) : (
          tasks.map((task) => (
            <KanbanTaskCard
              key={task.id}
              task={task}
              phase={task.phaseId ? phases.get(task.phaseId) : undefined}
              today={today}
              canEdit={canEdit}
              dragging={draggingTask?.id === task.id}
              blocked={blockedTaskIds.has(task.id)}
              {...cardActions}
            />
          ))
        )}
      </View>
    </View>
  );
}

interface KanbanBoardProps extends Omit<ColumnProps, "status" | "tasks"> {
  tasks: ApiTask[];
  taskCount: number;
  summary: KanbanSummaryValues;
  searchOpen: boolean;
  search: string;
  activeFilterCount: number;
  scrollRef: RefObject<ScrollView | null>;
  overlayStyle: AnimatedStyle<ViewStyle>;
  onSearchToggle: () => void;
  onSearchChange: (value: string) => void;
  onControlsOpen: () => void;
  onScroll: (offset: number) => void;
}

export function KanbanBoard({
  tasks,
  taskCount,
  summary,
  searchOpen,
  search,
  activeFilterCount,
  scrollRef,
  overlayStyle,
  onSearchToggle,
  onSearchChange,
  onControlsOpen,
  onScroll,
  ...columnProps
}: KanbanBoardProps) {
  return (
    <>
      <KanbanToolbar
        taskCount={taskCount}
        canEdit={columnProps.canEdit}
        activeFilterCount={activeFilterCount}
        onSearch={onSearchToggle}
        onControls={onControlsOpen}
        onAdd={() => {
          columnProps.onAdd(TaskStatus.Todo);
        }}
      />
      {searchOpen ? <KanbanSearch value={search} onChange={onSearchChange} /> : null}
      <KanbanSummary summary={summary} />
      <ScrollView
        ref={scrollRef}
        horizontal
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={(event) => {
          onScroll(event.nativeEvent.contentOffset.x);
        }}
        contentContainerStyle={{ gap: KANBAN_COLUMN_GAP, paddingRight: 16 }}
        contentContainerClassName="items-start"
      >
        {KANBAN_STATUSES.map((status) => (
          <KanbanColumn
            key={status}
            status={status}
            tasks={tasks.filter((task) => task.status === status)}
            {...columnProps}
          />
        ))}
      </ScrollView>
      {columnProps.draggingTask ? (
        <Animated.View
          pointerEvents="none"
          style={[
            overlayStyle,
            { width: KANBAN_COLUMN_WIDTH - 22, position: "absolute", zIndex: 50 },
          ]}
          className="rounded-lg border border-primary bg-card p-3.5 shadow-lg"
        >
          <View className="flex-row items-center gap-2">
            <Ionicons name="move" size={16} color={theme.colors.primary} />
            <Text numberOfLines={2} className="flex-1 text-[15px] font-bold text-foreground">
              {columnProps.draggingTask.title}
            </Text>
          </View>
          <Text className="mt-1 text-xs text-muted-foreground">
            {columnProps.targetStatus
              ? `Move to ${statusLabel(columnProps.targetStatus)}`
              : "Cancel move"}
          </Text>
        </Animated.View>
      ) : null}
    </>
  );
}

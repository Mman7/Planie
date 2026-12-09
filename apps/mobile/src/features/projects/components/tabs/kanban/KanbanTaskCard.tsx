import { Ionicons } from "@expo/vector-icons";
import { Priority, TaskStatus } from "@repo/shared";
import { memo, useRef } from "react";
import { Pressable, Text, View, type LayoutChangeEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Card } from "@/components/ui/Card";
import { taskStatusColors, theme } from "@/constants/theme";
import { cn } from "@/lib/utils";
import type { ApiPhase, ApiTask } from "../../../services/planning";
import { isTaskOverdue } from "./kanban-utils";

const PRIORITY_COLOR: Record<Priority, string> = {
  [Priority.Low]: "#6B687E",
  [Priority.Medium]: "#9C6514",
  [Priority.High]: "#B45309",
  [Priority.Urgent]: "#C5303E",
};

interface KanbanTaskCardProps {
  task: ApiTask;
  phase: ApiPhase | undefined;
  today: string;
  canEdit: boolean;
  dragging: boolean;
  blocked: boolean;
  onOpen: (taskId: string) => void;
  onDragStart: (taskId: string, absoluteX: number, absoluteY: number) => void;
  onDragMove: (absoluteX: number, absoluteY: number) => void;
  onDragEnd: (absoluteX: number, absoluteY: number) => void;
  onDragCancel: () => void;
  onCardLayout: (taskId: string, y: number, height: number) => void;
}

function TaskAvatar({ name }: { name: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
  return (
    <View className="h-6 w-6 items-center justify-center rounded-full bg-secondary">
      <Text className="text-[10px] font-bold text-primary">{initials || "?"}</Text>
    </View>
  );
}

function TaskTitle({ task }: { task: ApiTask }) {
  const completed = task.status === TaskStatus.Completed;
  return (
    <View className="flex-row items-start gap-2">
      <View
        className="mt-1 h-2 w-2 rounded-full"
        style={{ backgroundColor: PRIORITY_COLOR[task.priority] }}
      />
      <Text
        numberOfLines={3}
        className={cn(
          "flex-1 text-[15px] font-semibold leading-5 text-foreground",
          completed && "text-muted-foreground line-through",
        )}
      >
        {task.title}
      </Text>
      {completed ? (
        <Ionicons name="checkmark-circle" size={17} color={theme.colors.primary} />
      ) : null}
    </View>
  );
}

function TaskMetadata({
  task,
  today,
  blocked,
}: {
  task: ApiTask;
  today: string;
  blocked: boolean;
}) {
  const overdue = isTaskOverdue(task, today);
  const dueText = task.dueDate ? `${overdue ? "Overdue · " : ""}${task.dueDate}` : "No due date";
  return (
    <View className="mt-2.5 flex-row items-center justify-between gap-2">
      <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
        <Ionicons
          name={overdue ? "alert-circle-outline" : "calendar-outline"}
          size={14}
          color={overdue ? taskStatusColors[TaskStatus.Cancelled].foreground : theme.colors.muted}
        />
        <Text
          className={cn("text-xs font-medium text-muted-foreground", overdue && "text-destructive")}
        >
          {dueText}
        </Text>
      </View>
      {blocked ? (
        <View className="flex-row items-center gap-1 rounded-full bg-amber-100 px-2 py-1">
          <Ionicons name="alert-circle" size={12} color="#9C6514" />
          <Text className="text-[10px] font-bold text-amber-800">Blocked</Text>
        </View>
      ) : null}
      {task.assigneeName ? <TaskAvatar name={task.assigneeName} /> : null}
    </View>
  );
}

function TaskPhase({ phase }: { phase: ApiPhase | undefined }) {
  if (!phase) return null;
  return (
    <View className="mt-2 self-start rounded-md bg-secondary px-2 py-1">
      <Text numberOfLines={1} className="text-[11px] font-semibold text-primary">
        {phase.name}
      </Text>
    </View>
  );
}

function KanbanTaskCardComponent({
  task,
  phase,
  today,
  canEdit,
  dragging,
  blocked,
  onOpen,
  onDragStart,
  onDragMove,
  onDragEnd,
  onDragCancel,
  onCardLayout,
}: KanbanTaskCardProps) {
  const cardRef = useRef<View>(null);
  const didDrag = useSharedValue(false);
  const pan = Gesture.Pan()
    .enabled(canEdit)
    .activateAfterLongPress(220)
    .onStart((event) => {
      didDrag.value = true;
      scheduleOnRN(onDragStart, task.id, event.absoluteX, event.absoluteY);
    })
    .onUpdate((event) => {
      scheduleOnRN(onDragMove, event.absoluteX, event.absoluteY);
    })
    .onEnd((event) => {
      scheduleOnRN(onDragEnd, event.absoluteX, event.absoluteY);
    })
    .onFinalize((_event, success) => {
      if (!success) scheduleOnRN(onDragCancel);
    });

  return (
    <GestureDetector gesture={pan}>
      <View
        ref={cardRef}
        className={dragging ? "opacity-30" : "opacity-100"}
        onLayout={(event: LayoutChangeEvent) => {
          cardRef.current?.measureInWindow((_x, y) => {
            onCardLayout(task.id, y, event.nativeEvent.layout.height);
          });
        }}
      >
        <Card className="gap-2.5 rounded-lg p-3.5">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open task ${task.title}`}
            onPress={() => {
              if (didDrag.value) {
                didDrag.value = false;
                return;
              }
              onOpen(task.id);
            }}
          >
            <TaskTitle task={task} />
            <TaskPhase phase={phase} />
            <TaskMetadata task={task} today={today} blocked={blocked} />
          </Pressable>
          {canEdit ? (
            <Text className="text-[10px] font-medium text-muted-foreground">Hold to move</Text>
          ) : null}
        </Card>
      </View>
    </GestureDetector>
  );
}

export const KanbanTaskCard = memo(KanbanTaskCardComponent);

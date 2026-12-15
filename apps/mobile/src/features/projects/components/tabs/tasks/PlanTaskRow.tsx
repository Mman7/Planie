import { Priority, TaskStatus } from "@repo/shared";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { ActionBottomSheet, type ActionBottomSheetItem } from "@/components/ui/ActionBottomSheet";
import { Badge, BadgeTone } from "@/components/ui/Badge";
import { theme } from "@/constants/theme";
import { cn } from "@/lib/utils";
import type { ApiTask } from "../../../services/planning";

const PRIORITY_COLOR: Record<Priority, string> = {
  [Priority.Urgent]: "#C5303E",
  [Priority.High]: "#E0531F",
  [Priority.Medium]: "#D9822B",
  [Priority.Low]: "#8A879E",
};

const PRIORITY_LABEL: Record<Priority, string> = {
  [Priority.Urgent]: "Urgent",
  [Priority.High]: "High",
  [Priority.Medium]: "Medium",
  [Priority.Low]: "Low",
};

export function formatShortDate(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function buildTaskMenuItems({
  done,
  isFirst,
  isLast,
  onOpen,
  onToggle,
  onStep,
  onMove,
}: {
  done: boolean;
  isFirst: boolean;
  isLast: boolean;
  onOpen: () => void;
  onToggle?: (completed: boolean) => void;
  onStep: (direction: -1 | 1) => void;
  onMove: () => void;
}): ActionBottomSheetItem[] {
  const items: ActionBottomSheetItem[] = [
    { label: "Open task", icon: "open-outline", onPress: onOpen },
  ];

  if (onToggle) {
    items.push({
      label: done ? "Mark as incomplete" : "Mark as completed",
      icon: done ? "ellipse-outline" : "checkmark-circle-outline",
      onPress: () => {
        onToggle(!done);
      },
    });
  }

  items.push(
    {
      label: "Move up",
      icon: "arrow-up-outline",
      disabled: isFirst,
      onPress: () => {
        onStep(-1);
      },
    },
    {
      label: "Move down",
      icon: "arrow-down-outline",
      disabled: isLast,
      onPress: () => {
        onStep(1);
      },
    },
    { label: "Move to another phase", icon: "swap-horizontal-outline", onPress: onMove },
  );

  return items;
}

export function PlanTaskRow({
  projectId,
  task,
  isBlocked,
  canEdit,
  isFirst,
  isLast,
  onToggle,
  onStep,
  onMove,
}: {
  projectId: string;
  task: ApiTask;
  isBlocked: boolean;
  canEdit: boolean;
  isFirst: boolean;
  isLast: boolean;
  onToggle?: (completed: boolean) => void;
  onStep: (direction: -1 | 1) => void;
  onMove: () => void;
}) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const done = task.status === TaskStatus.Completed;
  const due = formatShortDate(task.dueDate);

  const menuItems = buildTaskMenuItems({
    done,
    isFirst,
    isLast,
    onOpen: () => {
      router.push({
        pathname: "/projects/[projectId]/tasks/[taskId]",
        params: { projectId, taskId: task.id },
      });
    },
    onToggle,
    onStep,
    onMove,
  });

  const taskSubtitle = due
    ? `${PRIORITY_LABEL[task.priority]} priority · Due ${due}`
    : `${PRIORITY_LABEL[task.priority]} priority`;
  return (
    <View className="flex-row items-center justify-between gap-2 border-t border-border px-3.5 py-3">
      <View className="flex-1 flex-row items-center gap-2.5">
        <MaterialCommunityIcons name="drag-vertical" size={16} color={theme.colors.muted} />
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: done }}
          accessibilityLabel={`Mark ${task.title} as ${done ? "incomplete" : "completed"}`}
          disabled={!canEdit || !onToggle}
          onPress={() => {
            onToggle?.(!done);
          }}
          hitSlop={8}
          className={cn(
            "h-5 w-5 items-center justify-center rounded-[6px]",
            done ? "bg-[#118A54]" : "border-[1.5px] border-muted-foreground/60 bg-card",
          )}
        >
          {done ? <Ionicons name="checkmark" size={14} color="#FFFFFF" /> : null}
        </Pressable>

        <Pressable
          className="flex-1 gap-0.5"
          accessibilityRole="button"
          accessibilityLabel={`Open task ${task.title}`}
          onPress={() => {
            router.push({
              pathname: "/projects/[projectId]/tasks/[taskId]",
              params: { projectId, taskId: task.id },
            });
          }}
        >
          <Text
            className={cn(
              "text-[15px] font-medium text-foreground",
              done && "text-muted-foreground line-through",
            )}
            numberOfLines={2}
          >
            {task.title}
          </Text>
          <View className="flex-row items-center">
            <Text
              className="text-[12px] font-semibold"
              style={{ color: PRIORITY_COLOR[task.priority] }}
            >
              {PRIORITY_LABEL[task.priority]}
            </Text>
            {due ? (
              <Text className="text-[12px] text-muted-foreground"> · {due}</Text>
            ) : null}
          </View>
        </Pressable>
      </View>

      {isBlocked ? <Badge label="Blocked" tone={BadgeTone.Warning} /> : null}
      {canEdit ? (
        <Pressable
          onPress={() => {
            setMenuOpen(true);
          }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Task options for ${task.title}`}
          className="p-1"
        >
          <Ionicons name="ellipsis-horizontal" size={18} color={theme.colors.muted} />
        </Pressable>
      ) : null}

      <ActionBottomSheet
        visible={menuOpen}
        title={task.title}
        subtitle={taskSubtitle}
        items={menuItems}
        onClose={() => { setMenuOpen(false); }}
      />
    </View>
  );
}

import { Priority, TaskStatus } from "@repo/shared";
import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { Badge, BadgeTone } from "@/components/ui/Badge";
import { cn } from "@/lib/utils";
import type { ApiTask } from "../../../services/planning";

const PRIORITY_DOT: Record<Priority, string> = {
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

export function PlanTaskRow({
  projectId,
  task,
  isBlocked,
  canEdit,
  isFirst,
  isLast,
  onStep,
  onMove,
}: {
  projectId: string;
  task: ApiTask;
  isBlocked: boolean;
  canEdit: boolean;
  isFirst: boolean;
  isLast: boolean;
  onStep: (direction: -1 | 1) => void;
  onMove: () => void;
}) {
  const router = useRouter();
  const done = task.status === TaskStatus.Completed;
  const due = formatShortDate(task.dueDate);
  const subLabel = due
    ? `${PRIORITY_LABEL[task.priority]} · ${due}`
    : PRIORITY_LABEL[task.priority];

  return (
    <View className="flex-row items-center justify-between gap-2 border-t border-border px-4 py-3">
      <Pressable
        className="flex-1 gap-[5px]"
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
        <View className="flex-row items-center gap-1.5">
          <View
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: PRIORITY_DOT[task.priority] }}
          />
          <Text className="text-[13px] text-muted-foreground">{subLabel}</Text>
        </View>
      </Pressable>
      {isBlocked ? <Badge label="Blocked" tone={BadgeTone.Warning} /> : null}
      {canEdit ? (
        <View className="flex-row gap-1">
          <IconButton
            label="Move task up"
            text="↑"
            disabled={isFirst}
            onPress={() => {
              onStep(-1);
            }}
          />
          <IconButton
            label="Move task down"
            text="↓"
            disabled={isLast}
            onPress={() => {
              onStep(1);
            }}
          />
          <IconButton label={`Move ${task.title} to another phase`} text="⇄" onPress={onMove} />
        </View>
      ) : null}
    </View>
  );
}

function IconButton({
  label,
  text,
  disabled,
  onPress,
}: {
  label: string;
  text: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      className={cn(
        "h-8 w-8 items-center justify-center rounded-full border border-border",
        disabled && "opacity-35",
      )}
    >
      <Text className="text-[15px] font-semibold text-foreground">{text}</Text>
    </Pressable>
  );
}

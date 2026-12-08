import { taskStatusColors } from "@/constants/theme";
import type { ApiTask } from "../../../services/planning";
import { Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import type { TimelineZoom } from "./timeline-date-utils";
import { useTaskBarGestures } from "./useTaskBarGestures";

const HANDLE_WIDTH = 24;

export function TaskTimelineBar({
  task,
  x,
  width,
  zoom,
  canEdit,
  saving,
  onSelect,
  onDateChange,
}: {
  task: ApiTask;
  x: number;
  width: number;
  zoom: TimelineZoom;
  canEdit: boolean;
  saving: boolean;
  onSelect: () => void;
  onDateChange: (startDate: string, dueDate: string) => void;
}) {
  const status = taskStatusColors[task.status];
  const { gestures, offsetX, previewDates, resizeLeft, resizeRight } = useTaskBarGestures({
    task,
    zoom,
    canEdit,
    saving,
    onSelect,
    onDateChange,
  });
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: offsetX.value + resizeLeft.value }],
    width: Math.max(width - resizeLeft.value + resizeRight.value, HANDLE_WIDTH),
    opacity: saving ? 0.65 : 1,
  }));

  return (
    <>
      {previewDates ? (
        <View
          pointerEvents="none"
          style={{ left: Math.max(4, x - 10), top: 1, width: Math.min(180, width + 50) }}
          className="absolute z-30 rounded-md bg-foreground px-2 py-1"
        >
          <Text className="text-[10px] font-semibold text-background" numberOfLines={1}>
            {previewDates}
          </Text>
        </View>
      ) : null}
      <Animated.View
        accessibilityLabel={`${task.title}, ${String(task.startDate)} to ${String(task.dueDate)}`}
        style={[{ position: "absolute", left: x, top: 10, height: 32 }, animatedStyle]}
      >
        <GestureDetector gesture={Gesture.Exclusive(gestures.moveGesture, gestures.tapGesture)}>
          <View
            className="flex-1 items-center justify-center overflow-hidden rounded-[6px] border px-5"
            style={{ backgroundColor: status.background, borderColor: status.border }}
          >
            <Text
              className="text-[12px] font-semibold"
              style={{ color: status.foreground }}
              numberOfLines={1}
            >
              {width >= 100 ? task.title : ""}
            </Text>
          </View>
        </GestureDetector>
        {canEdit ? (
          <>
            <GestureDetector gesture={gestures.leftGesture}>
              <View className="absolute left-0 top-0 z-10 h-8 w-6 items-center justify-center">
                <View className="h-4 w-[3px] rounded-full bg-foreground/25" />
              </View>
            </GestureDetector>
            <GestureDetector gesture={gestures.rightGesture}>
              <View className="absolute right-0 top-0 z-10 h-8 w-6 items-center justify-center">
                <View className="h-4 w-[3px] rounded-full bg-foreground/25" />
              </View>
            </GestureDetector>
          </>
        ) : null}
      </Animated.View>
    </>
  );
}

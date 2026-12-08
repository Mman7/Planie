import type { ApiTask } from "../../../services/planning";
import { useEffect, useState } from "react";
import { Gesture } from "react-native-gesture-handler";
import { useSharedValue, withSpring } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { addDays, differenceInDays, type TimelineZoom } from "./timeline-date-utils";

function snapGestureDelta(pixelDelta: number, zoom: TimelineZoom): number {
  "worklet";
  const dayWidths: Record<TimelineZoom, number> = { day: 34, week: 11, month: 3.8, quarter: 1.6 };
  const unitDays: Record<TimelineZoom, number> = { day: 1, week: 7, month: 30, quarter: 90 };
  return Math.round(pixelDelta / dayWidths[zoom] / unitDays[zoom]) * unitDays[zoom];
}

function useDatePreview(task: ApiTask, onDateChange: (startDate: string, dueDate: string) => void) {
  const [previewDates, setPreviewDates] = useState<string | null>(null);
  const durationDays =
    task.startDate && task.dueDate ? differenceInDays(task.startDate, task.dueDate) : 0;

  const preview = (deltaStart: number, deltaEnd: number) => {
    if (!task.startDate || !task.dueDate) return;
    const startDate = addDays(task.startDate, deltaStart);
    const dueDate = addDays(task.dueDate, deltaEnd);
    setPreviewDates(`${startDate} to ${dueDate}`);
  };

  const finish = (deltaStart: number, deltaEnd: number) => {
    if (!task.startDate || !task.dueDate) return;
    const startDate = addDays(task.startDate, deltaStart);
    const dueDate = addDays(task.dueDate, deltaEnd);
    setPreviewDates(null);
    if (startDate !== task.startDate || dueDate !== task.dueDate) {
      onDateChange(startDate, dueDate);
    }
  };

  return { durationDays, finish, preview, previewDates, setPreviewDates };
}

export function useTaskBarGestures({
  task,
  zoom,
  canEdit,
  saving,
  onSelect,
  onDateChange,
}: {
  task: ApiTask;
  zoom: TimelineZoom;
  canEdit: boolean;
  saving: boolean;
  onSelect: () => void;
  onDateChange: (startDate: string, dueDate: string) => void;
}) {
  const offsetX = useSharedValue(0);
  const resizeLeft = useSharedValue(0);
  const resizeRight = useSharedValue(0);
  const snappedDelta = useSharedValue(0);
  const { durationDays, finish, preview, previewDates, setPreviewDates } = useDatePreview(
    task,
    onDateChange,
  );

  useEffect(() => {
    offsetX.value = 0;
    resizeLeft.value = 0;
    resizeRight.value = 0;
  }, [offsetX, resizeLeft, resizeRight, task.startDate, task.dueDate]);

  const moveGesture = Gesture.Pan()
    .enabled(canEdit && !saving)
    .activeOffsetX([-6, 6])
    .onUpdate((event) => {
      const delta = snapGestureDelta(event.translationX, zoom);
      if (delta === snappedDelta.value) return;
      snappedDelta.value = delta;
      offsetX.value = event.translationX;
      scheduleOnRN(preview, delta, delta);
    })
    .onEnd(() => {
      const delta = snappedDelta.value;
      scheduleOnRN(finish, delta, delta);
      offsetX.value = withSpring(0);
      snappedDelta.value = 0;
    })
    .onFinalize(() => {
      scheduleOnRN(setPreviewDates, null);
    });

  const tapGesture = Gesture.Tap().onEnd(() => {
    scheduleOnRN(onSelect);
  });

  const leftGesture = Gesture.Pan()
    .enabled(canEdit && !saving)
    .activeOffsetX([-4, 4])
    .onUpdate((event) => {
      const delta = Math.min(snapGestureDelta(event.translationX, zoom), durationDays);
      if (delta === snappedDelta.value) return;
      snappedDelta.value = delta;
      resizeLeft.value = event.translationX;
      scheduleOnRN(preview, delta, 0);
    })
    .onEnd(() => {
      scheduleOnRN(finish, snappedDelta.value, 0);
      resizeLeft.value = withSpring(0);
      snappedDelta.value = 0;
    });

  const rightGesture = Gesture.Pan()
    .enabled(canEdit && !saving)
    .activeOffsetX([-4, 4])
    .onUpdate((event) => {
      const delta = Math.max(snapGestureDelta(event.translationX, zoom), -durationDays);
      if (delta === snappedDelta.value) return;
      snappedDelta.value = delta;
      resizeRight.value = event.translationX;
      scheduleOnRN(preview, 0, delta);
    })
    .onEnd(() => {
      scheduleOnRN(finish, 0, snappedDelta.value);
      resizeRight.value = withSpring(0);
      snappedDelta.value = 0;
    });

  return {
    gestures: { leftGesture, moveGesture, rightGesture, tapGesture },
    offsetX,
    previewDates,
    resizeLeft,
    resizeRight,
  };
}

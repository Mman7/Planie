import type { TaskStatus } from "@repo/shared";
import { useRef, useState } from "react";
import { type LayoutChangeEvent, type ScrollView, type View } from "react-native";
import { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import type { ApiTask } from "../../../services/planning";
import {
  calculateKanbanInsertIndex,
  KANBAN_STATUSES,
  kanbanDestinationIndex,
} from "./kanban-utils";
import { useKanbanMoveMutation } from "./useKanbanMoveMutation";

export function useKanbanDrag(projectId: string, tasks: ApiTask[]) {
  const boardRef = useRef<View>(null);
  const scrollRef = useRef<ScrollView>(null);
  const boardX = useRef(0);
  const boardY = useRef(0);
  const boardWidth = useRef(0);
  const scrollX = useRef(0);
  const draggedTaskId = useRef<string | null>(null);
  const cardLayouts = useRef(new Map<string, { y: number; height: number }>());
  const [draggingTask, setDraggingTask] = useState<ApiTask | null>(null);
  const [targetStatus, setTargetStatus] = useState<TaskStatus | null>(null);
  const overlayX = useSharedValue(0);
  const overlayY = useSharedValue(0);
  const overlayStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: overlayX.value }, { translateY: overlayY.value }],
  }));

  const moveTask = useKanbanMoveMutation(projectId, tasks);

  function destinationAt(absoluteX: number, absoluteY: number) {
    overlayX.value = absoluteX - boardX.current - 142;
    overlayY.value = absoluteY - boardY.current - 36;
    const contentX = absoluteX - boardX.current + scrollX.current;
    const status = KANBAN_STATUSES[kanbanDestinationIndex(contentX)];
    setTargetStatus((current) => (current === status ? current : status));

    const localX = absoluteX - boardX.current;
    const atLeftEdge = localX < 52;
    const atRightEdge = localX > boardWidth.current - 52;
    if (atLeftEdge) {
      scrollX.current = Math.max(0, scrollX.current - 22);
      scrollRef.current?.scrollTo({ x: scrollX.current, animated: false });
    } else if (atRightEdge) {
      scrollX.current += 22;
      scrollRef.current?.scrollTo({ x: scrollX.current, animated: false });
    }
    return status;
  }

  function startDrag(taskId: string, absoluteX: number, absoluteY: number) {
    const task = tasks.find((item) => item.id === taskId) ?? null;
    draggedTaskId.current = taskId;
    setDraggingTask(task);
    setTargetStatus(task?.status ?? null);
    destinationAt(absoluteX, absoluteY);
  }

  function cancelDrag() {
    draggedTaskId.current = null;
    setDraggingTask(null);
    setTargetStatus(null);
  }

  function getDestinationPosition(status: TaskStatus, absoluteY: number, draggedTaskId: string) {
    return calculateKanbanInsertIndex({
      tasks,
      status,
      draggedTaskId,
      absoluteY,
      layouts: cardLayouts.current,
    });
  }

  function registerCardLayout(taskId: string, y: number, height: number) {
    cardLayouts.current.set(taskId, { y, height });
  }

  function finishDrag(absoluteX: number, absoluteY: number) {
    const taskId = draggedTaskId.current;
    const task = tasks.find((item) => item.id === taskId);
    const destination = destinationAt(absoluteX, absoluteY);
    if (!task) {
      cancelDrag();
      return;
    }

    const position = getDestinationPosition(destination, absoluteY, task.id);
    const sourceTasks = tasks
      .filter((item) => item.status === task.status)
      .sort((left, right) => left.position - right.position);
    const currentIndex = sourceTasks.findIndex((item) => item.id === task.id);

    const movedStatus = task.status !== destination;
    const movedPosition = task.status === destination ? position !== currentIndex : true;
    if ((movedStatus || movedPosition) && !moveTask.isPending) {
      moveTask.mutate({ taskId: task.id, nextStatus: destination, position });
    }
    cancelDrag();
  }

  function onBoardLayout(event: LayoutChangeEvent) {
    boardWidth.current = event.nativeEvent.layout.width;
    boardRef.current?.measureInWindow((x, y) => {
      boardX.current = x;
      boardY.current = y;
    });
  }

  function onScroll(offset: number) {
    scrollX.current = offset;
  }

  return {
    boardRef,
    scrollRef,
    overlayStyle,
    draggingTask,
    targetStatus,
    onBoardLayout,
    onScroll,
    registerCardLayout,
    startDrag,
    moveDrag: destinationAt,
    finishDrag,
    cancelDrag,
  };
}

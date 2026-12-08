import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import type { Milestone } from "../../../services/planning";
import { TaskTimelineBar } from "./TaskTimelineBar";
import { TIMELINE_ROW_HEIGHT } from "./TimelineSidebar";
import type { TimelineDisplayRow } from "./timeline.types";
import { dateToPosition, taskBarGeometry, type TimelineZoom } from "./timeline-date-utils";

type BarLayout = { x: number; width: number };

function PhaseContent({
  row,
  rangeStart,
  zoom,
}: {
  row: Extract<TimelineDisplayRow, { kind: "phase" }>;
  rangeStart: string;
  zoom: TimelineZoom;
}) {
  if (!row.phase?.startDate) return null;
  const dueDate = row.phase.dueDate ?? row.phase.endDate;
  if (!dueDate) return null;
  const geometry = taskBarGeometry(row.phase.startDate, dueDate, rangeStart, zoom);
  if (!geometry) return null;
  return (
    <View
      className="absolute top-[19px] h-3 rounded-[3px] border border-[#D8CFF9] bg-[#EDE9FE]"
      style={{ left: geometry.x, width: geometry.width }}
    />
  );
}

function TaskContent({
  row,
  taskLayout,
  rangeStart,
  zoom,
  canEdit,
  savingTaskId,
  onTaskSelect,
  onTaskDateChange,
}: {
  row: Extract<TimelineDisplayRow, { kind: "task" }>;
  taskLayout: Map<string, BarLayout>;
  rangeStart: string;
  zoom: TimelineZoom;
  canEdit: boolean;
  savingTaskId?: string;
  onTaskSelect: (taskId: string) => void;
  onTaskDateChange: (taskId: string, startDate: string, dueDate: string) => void;
}) {
  const task = row.task;
  const geometry = taskBarGeometry(task.startDate, task.dueDate, rangeStart, zoom);
  if (!geometry) {
    return (
      <Pressable
        accessibilityRole="button"
        className="absolute left-2 top-3 rounded-[5px] border border-dashed border-border bg-background px-2 py-1.5"
        onPress={() => {
          onTaskSelect(task.id);
        }}
      >
        <Text className="text-[10px] font-medium text-muted-foreground">Add dates</Text>
      </Pressable>
    );
  }
  return (
    <TaskTimelineBar
      task={task}
      x={taskLayout.get(task.id)?.x ?? geometry.x}
      width={taskLayout.get(task.id)?.width ?? geometry.width}
      zoom={zoom}
      canEdit={canEdit}
      saving={savingTaskId === task.id}
      onSelect={() => {
        onTaskSelect(task.id);
      }}
      onDateChange={(startDate, dueDate) => {
        onTaskDateChange(task.id, startDate, dueDate);
      }}
    />
  );
}

export function TimelineCanvasRows({
  rows,
  taskLayout,
  rangeStart,
  rangeEnd,
  zoom,
  dayWidth,
  canEdit,
  savingTaskId,
  milestones,
  onTaskSelect,
  onTaskDateChange,
}: {
  rows: TimelineDisplayRow[];
  taskLayout: Map<string, BarLayout>;
  rangeStart: string;
  rangeEnd: string;
  zoom: TimelineZoom;
  dayWidth: number;
  canEdit: boolean;
  savingTaskId?: string;
  milestones: Milestone[];
  onTaskSelect: (taskId: string) => void;
  onTaskDateChange: (taskId: string, startDate: string, dueDate: string) => void;
}) {
  const [selectedMilestone, setSelectedMilestone] = useState<string | null>(null);

  return (
    <>
      {rows.map((row, index) => (
        <View
          key={row.key}
          className={row.kind === "phase" ? "relative bg-[#FAF9FC]/45" : "relative"}
          style={{
            position: "absolute",
            top: index * TIMELINE_ROW_HEIGHT,
            left: 0,
            right: 0,
            height: TIMELINE_ROW_HEIGHT,
          }}
        >
          {row.kind === "phase" ? (
            <PhaseContent row={row} rangeStart={rangeStart} zoom={zoom} />
          ) : (
            <TaskContent
              row={row}
              taskLayout={taskLayout}
              rangeStart={rangeStart}
              zoom={zoom}
              canEdit={canEdit}
              savingTaskId={savingTaskId}
              onTaskSelect={onTaskSelect}
              onTaskDateChange={onTaskDateChange}
            />
          )}
        </View>
      ))}
      {milestones.map((milestone) => {
        if (milestone.dueDate < rangeStart || milestone.dueDate > rangeEnd) return null;
        const x = dateToPosition(milestone.dueDate, rangeStart, zoom) + dayWidth / 2;
        return (
          <Pressable
            key={milestone.id}
            accessibilityRole="button"
            accessibilityLabel={`Milestone ${milestone.title}, ${milestone.dueDate}`}
            className="absolute z-20 items-center"
            style={{ left: x - 16, top: 4 }}
            onPress={() => {
              setSelectedMilestone(milestone.id);
              Alert.alert(
                milestone.title,
                `${milestone.dueDate}\n${milestone.status.replaceAll("_", " ").toLowerCase()}`,
              );
            }}
          >
            <View className="h-3 w-3 rotate-45 border border-[#A06A16] bg-[#F0B95B]" />
            {selectedMilestone === milestone.id ? (
              <Text
                className="mt-1 rounded bg-foreground px-1.5 py-0.5 text-[9px] text-background"
                numberOfLines={1}
              >
                {milestone.title}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </>
  );
}

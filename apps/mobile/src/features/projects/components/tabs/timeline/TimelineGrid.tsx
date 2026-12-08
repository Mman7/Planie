import { forwardRef } from "react";
import { ScrollView, View } from "react-native";
import type { ApiDependency, ApiTask, Milestone } from "../../../services/planning";
import { TimelineCanvasRows } from "./TimelineCanvasRows";
import { TimelineGridBackground } from "./TimelineGridBackground";
import { TimelineHeader } from "./TimelineHeader";
import { TIMELINE_ROW_HEIGHT, TimelineSidebar } from "./TimelineSidebar";
import type { TimelineDisplayRow, TimelineGridHandle } from "./timeline.types";
import { useTimelineLayout } from "./useTimelineLayout";
import { useTimelineScroll } from "./useTimelineScroll";
import { todayDateOnly, type TimelineZoom } from "./timeline-date-utils";

const ROW_HEIGHT = TIMELINE_ROW_HEIGHT;

export const TimelineGrid = forwardRef<
  TimelineGridHandle,
  {
    rows: TimelineDisplayRow[];
    tasks: ApiTask[];
    dependencies: ApiDependency[];
    milestones: Milestone[];
    rangeStart: string;
    rangeEnd: string;
    zoom: TimelineZoom;
    compactSidebar: boolean;
    showDependencies: boolean;
    canEdit: boolean;
    savingTaskId?: string;
    onTogglePhase: (phaseId: string) => void;
    onTaskSelect: (taskId: string) => void;
    onTaskDateChange: (taskId: string, startDate: string, dueDate: string) => void;
  }
>(function TimelineGrid(
  {
    rows,
    tasks,
    dependencies,
    milestones,
    rangeStart,
    rangeEnd,
    zoom,
    compactSidebar,
    showDependencies,
    canEdit,
    savingTaskId,
    onTogglePhase,
    onTaskSelect,
    onTaskDateChange,
  },
  ref,
) {
  const sidebarWidth = compactSidebar ? 104 : 148;
  const layout = useTimelineLayout({ rows, tasks, rangeStart, rangeEnd, zoom });
  const scroll = useTimelineScroll(ref, rangeStart, zoom, layout.dayWidth);
  const bodyHeight = rows.length * ROW_HEIGHT;
  const today = todayDateOnly();
  const { columnLayouts, gridWidth, taskLayout, taskRowIndex } = layout;

  return (
    <ScrollView
      className="mt-2 flex-1 rounded-[8px] border border-border bg-card"
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator
    >
      <View className="flex-row">
        <TimelineSidebar
          rows={rows}
          width={sidebarWidth}
          compact={compactSidebar}
          onTogglePhase={onTogglePhase}
          onTaskSelect={onTaskSelect}
        />

        <ScrollView
          ref={scroll.horizontalRef}
          horizontal
          nestedScrollEnabled
          showsHorizontalScrollIndicator
          className="flex-1"
          onLayout={(event) => {
            scroll.viewportWidth.current = event.nativeEvent.layout.width;
          }}
          onScroll={(event) => {
            scroll.scrollX.current = event.nativeEvent.contentOffset.x;
          }}
          scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ width: gridWidth }}>
            <TimelineHeader columns={columnLayouts} zoom={zoom} />

            <View style={{ height: bodyHeight }}>
              <TimelineGridBackground
                columns={columnLayouts}
                rows={rows}
                dependencies={dependencies}
                taskLayout={taskLayout}
                taskRowIndex={taskRowIndex}
                width={gridWidth}
                height={bodyHeight}
                rowHeight={ROW_HEIGHT}
                rangeStart={rangeStart}
                rangeEnd={rangeEnd}
                zoom={zoom}
                today={today}
                dayWidth={layout.dayWidth}
                showDependencies={showDependencies}
              />

              <TimelineCanvasRows
                rows={rows}
                taskLayout={taskLayout}
                rangeStart={rangeStart}
                rangeEnd={rangeEnd}
                zoom={zoom}
                dayWidth={layout.dayWidth}
                canEdit={canEdit}
                savingTaskId={savingTaskId}
                milestones={milestones}
                onTaskSelect={onTaskSelect}
                onTaskDateChange={onTaskDateChange}
              />
            </View>
          </View>
        </ScrollView>
      </View>
    </ScrollView>
  );
});

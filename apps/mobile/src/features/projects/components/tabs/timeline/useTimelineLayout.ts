import { useMemo } from "react";
import type { ApiTask } from "../../../services/planning";
import type { TimelineDisplayRow } from "./timeline.types";
import {
  ZOOM_DAY_WIDTH,
  dateToPosition,
  differenceInDays,
  getTimelineColumns,
  taskBarGeometry,
  type TimelineZoom,
} from "./timeline-date-utils";

export function useTimelineLayout({
  rows,
  tasks,
  rangeStart,
  rangeEnd,
  zoom,
}: {
  rows: TimelineDisplayRow[];
  tasks: ApiTask[];
  rangeStart: string;
  rangeEnd: string;
  zoom: TimelineZoom;
}) {
  const dayWidth = ZOOM_DAY_WIDTH[zoom];
  const MAX_TIMELINE_WIDTH = 12_000;
  const naturalGridWidth = (differenceInDays(rangeStart, rangeEnd) + 1) * dayWidth;
  const gridWidth = Math.min(naturalGridWidth, MAX_TIMELINE_WIDTH);
  const columns = useMemo(
    () => getTimelineColumns(rangeStart, rangeEnd, zoom),
    [rangeEnd, rangeStart, zoom],
  );
  const columnLayouts = useMemo(
    () =>
      columns.map((date, index) => {
        const x = dateToPosition(date, rangeStart, zoom);
        const next = columns[index + 1];
        return {
          date,
          x,
          width: next ? dateToPosition(next, rangeStart, zoom) - x : gridWidth - x,
        };
      }),
    [columns, gridWidth, rangeStart, zoom],
  );
  const taskRowIndex = useMemo(
    () =>
      new Map(
        rows.flatMap((row, index) => (row.kind === "task" ? [[row.task.id, index] as const] : [])),
      ),
    [rows],
  );
  const taskLayout = useMemo(
    () =>
      new Map(
        tasks.flatMap((task) => {
          const geometry = taskBarGeometry(task.startDate, task.dueDate, rangeStart, zoom);
          return geometry ? [[task.id, geometry] as const] : [];
        }),
      ),
    [rangeStart, tasks, zoom],
  );
  return { columnLayouts, dayWidth, gridWidth, taskLayout, taskRowIndex };
}

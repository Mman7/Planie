import { View } from "react-native";
import type { ApiDependency } from "../../../services/planning";
import { dateToPosition, isWeekend, type TimelineZoom } from "./timeline-date-utils";
import type { TimelineDisplayRow } from "./timeline.types";

type BarLayout = { x: number; width: number };
type ColumnLayout = { date: string; x: number; width: number };

function WeekendColumns({
  columns,
  zoom,
  height,
}: {
  columns: ColumnLayout[];
  zoom: TimelineZoom;
  height: number;
}) {
  if (zoom !== "day") return null;
  return columns
    .filter(({ date }) => isWeekend(date))
    .map(({ date, x, width }) => (
      <View
        key={`weekend-${date}`}
        style={{
          position: "absolute",
          left: x,
          top: 0,
          width,
          height,
          backgroundColor: "#ECEAF2",
          opacity: 0.45,
        }}
      />
    ));
}

function VerticalGridLines({ columns, height }: { columns: ColumnLayout[]; height: number }) {
  return columns.map(({ date, x }) => (
    <View
      key={date}
      style={{
        position: "absolute",
        left: x,
        top: 0,
        width: 1,
        height,
        backgroundColor: "#E6E4F0",
      }}
    />
  ));
}

function HorizontalGridLines({
  rows,
  rowHeight,
  width,
}: {
  rows: TimelineDisplayRow[];
  rowHeight: number;
  width: number;
}) {
  return rows.map((row, index) => (
    <View
      key={row.key}
      style={{
        position: "absolute",
        left: 0,
        top: (index + 1) * rowHeight,
        width,
        height: 1,
        backgroundColor: "#ECEAF2",
      }}
    />
  ));
}

function dependencyLines(
  dependencies: ApiDependency[],
  taskLayout: Map<string, BarLayout>,
  taskRowIndex: Map<string, number>,
  rowHeight: number,
) {
  return dependencies.flatMap((dependency) => {
    const from = taskLayout.get(dependency.dependsOnTaskId);
    const to = taskLayout.get(dependency.taskId);
    const fromRow = taskRowIndex.get(dependency.dependsOnTaskId);
    const toRow = taskRowIndex.get(dependency.taskId);
    if (!from || !to || fromRow === undefined || toRow === undefined) return [];
    const x1 = from.x + from.width;
    const y1 = fromRow * rowHeight + rowHeight / 2;
    const x2 = to.x;
    const y2 = toRow * rowHeight + rowHeight / 2;
    const bendX = x2 > x1 ? x1 + Math.max(8, (x2 - x1) / 2) : x1 + 12;
    return [
      {
        dependencyId: dependency.id,
        x1,
        y1,
        x2,
        y2,
        bendX,
      },
    ];
  });
}

function DependencyLines({
  lines,
}: {
  lines: {
    dependencyId: string;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    bendX: number;
  }[];
}) {
  return lines.map(({ dependencyId, x1, y1, x2, y2, bendX }) => (
    <View key={dependencyId}>
      <View
        style={{
          position: "absolute",
          left: Math.min(x1, bendX),
          top: y1,
          width: Math.abs(bendX - x1),
          height: 1.5,
          backgroundColor: "#8B849D",
        }}
      />
      <View
        style={{
          position: "absolute",
          left: bendX,
          top: Math.min(y1, y2),
          width: 1.5,
          height: Math.max(1.5, Math.abs(y2 - y1)),
          backgroundColor: "#8B849D",
        }}
      />
      <View
        style={{
          position: "absolute",
          left: Math.min(bendX, x2),
          top: y2,
          width: Math.max(1.5, Math.abs(x2 - bendX)),
          height: 1.5,
          backgroundColor: "#8B849D",
        }}
      />
      <View
        style={{
          position: "absolute",
          left: x2 - 2.5,
          top: y2 - 2.5,
          width: 5,
          height: 5,
          borderRadius: 2.5,
          backgroundColor: "#8B849D",
        }}
      />
    </View>
  ));
}

export function TimelineGridBackground({
  columns,
  rows,
  dependencies,
  taskLayout,
  taskRowIndex,
  width,
  height,
  rowHeight,
  rangeStart,
  rangeEnd,
  zoom,
  today,
  dayWidth,
  showDependencies,
}: {
  columns: ColumnLayout[];
  rows: TimelineDisplayRow[];
  dependencies: ApiDependency[];
  taskLayout: Map<string, BarLayout>;
  taskRowIndex: Map<string, number>;
  width: number;
  height: number;
  rowHeight: number;
  rangeStart: string;
  rangeEnd: string;
  zoom: TimelineZoom;
  today: string;
  dayWidth: number;
  showDependencies: boolean;
}) {
  const todayX = dateToPosition(today, rangeStart, zoom) + dayWidth / 2;
  const lines = showDependencies
    ? dependencyLines(dependencies, taskLayout, taskRowIndex, rowHeight)
    : [];
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width, height }}>
      <WeekendColumns columns={columns} zoom={zoom} height={height} />
      <VerticalGridLines columns={columns} height={height} />
      <HorizontalGridLines rows={rows} rowHeight={rowHeight} width={width} />
      <DependencyLines lines={lines} />
      {today >= rangeStart && today <= rangeEnd ? (
        <View
          style={{
            position: "absolute",
            left: todayX,
            top: 0,
            width: 2,
            height,
            backgroundColor: "#C5303E",
          }}
        />
      ) : null}
    </View>
  );
}

import { Text, View } from "react-native";
import { TIMELINE_HEADER_HEIGHT } from "./TimelineSidebar";
import { formatTimelineColumn, type TimelineZoom } from "./timeline-date-utils";

type ColumnLayout = { date: string; x: number; width: number };

export function TimelineHeader({ columns, zoom }: { columns: ColumnLayout[]; zoom: TimelineZoom }) {
  return (
    <View
      className="relative border-b border-border bg-[#FAF9FC]"
      style={{ height: TIMELINE_HEADER_HEIGHT }}
    >
      {columns.map(({ date, x, width }) => (
        <View
          key={date}
          className="absolute h-full justify-center border-r border-border px-1"
          style={{ left: x, width: Math.max(width, 1) }}
        >
          <Text
            className="text-center text-[10px] font-semibold text-muted-foreground"
            numberOfLines={1}
          >
            {formatTimelineColumn(date, zoom)}
          </Text>
        </View>
      ))}
    </View>
  );
}

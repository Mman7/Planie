import { useImperativeHandle, useRef, type ForwardedRef } from "react";
import type { ScrollView } from "react-native";
import type { TimelineGridHandle } from "./timeline.types";
import { addDays, dateToPosition, type TimelineZoom } from "./timeline-date-utils";

export function useTimelineScroll(
  ref: ForwardedRef<TimelineGridHandle>,
  rangeStart: string,
  zoom: TimelineZoom,
  dayWidth: number,
) {
  const horizontalRef = useRef<ScrollView>(null);
  const viewportWidth = useRef(0);
  const scrollX = useRef(0);

  useImperativeHandle(ref, () => ({
    getCenterDate() {
      const centerDay = Math.round((scrollX.current + viewportWidth.current / 2) / dayWidth);
      return addDays(rangeStart, centerDay);
    },
    scrollToDate(date: string) {
      const target =
        dateToPosition(date, rangeStart, zoom) - viewportWidth.current / 2 + dayWidth / 2;
      horizontalRef.current?.scrollTo({ x: Math.max(0, target), animated: true });
    },
  }));

  return { horizontalRef, viewportWidth, scrollX };
}

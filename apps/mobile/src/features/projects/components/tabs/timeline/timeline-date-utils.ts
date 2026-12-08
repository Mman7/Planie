import { isValidDateOnly } from "@repo/shared";

export type TimelineZoom = "day" | "week" | "month" | "quarter";

const DAY_MS = 24 * 60 * 60 * 1000;

export const ZOOM_DAY_WIDTH: Record<TimelineZoom, number> = {
  day: 34,
  week: 11,
  month: 3.8,
  quarter: 1.6,
};

export function parseDateOnly(value: string): Date | null {
  if (!isValidDateOnly(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function todayDateOnly(now = new Date()): string {
  return formatDateOnly(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

export function addDays(value: string, amount: number): string {
  const date = parseDateOnly(value);
  if (!date) throw new Error(`Invalid date-only value: ${value}`);
  date.setUTCDate(date.getUTCDate() + amount);
  return formatDateOnly(date);
}

export function differenceInDays(start: string, end: string): number {
  const startDate = parseDateOnly(start);
  const endDate = parseDateOnly(end);
  if (!startDate || !endDate) throw new Error("Cannot compare invalid date-only values");
  return Math.round((endDate.getTime() - startDate.getTime()) / DAY_MS);
}

export function startOfUnit(value: string, zoom: TimelineZoom): string {
  const date = parseDateOnly(value);
  if (!date) throw new Error(`Invalid date-only value: ${value}`);
  if (zoom === "month")
    return formatDateOnly(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)));
  if (zoom === "quarter") {
    return formatDateOnly(
      new Date(Date.UTC(date.getUTCFullYear(), Math.floor(date.getUTCMonth() / 3) * 3, 1)),
    );
  }
  if (zoom === "week") {
    const mondayOffset = (date.getUTCDay() + 6) % 7;
    date.setUTCDate(date.getUTCDate() - mondayOffset);
  }
  return formatDateOnly(date);
}

export function addTimelineUnit(value: string, zoom: TimelineZoom): string {
  const date = parseDateOnly(value);
  if (!date) throw new Error(`Invalid date-only value: ${value}`);
  if (zoom === "day") date.setUTCDate(date.getUTCDate() + 1);
  if (zoom === "week") date.setUTCDate(date.getUTCDate() + 7);
  if (zoom === "month") date.setUTCMonth(date.getUTCMonth() + 1, 1);
  if (zoom === "quarter") date.setUTCMonth(date.getUTCMonth() + 3, 1);
  return formatDateOnly(date);
}

export function getTimelineColumns(start: string, end: string, zoom: TimelineZoom): string[] {
  const columns: string[] = [];
  let cursor = startOfUnit(start, zoom);
  const final = startOfUnit(end, zoom);
  while (cursor <= final) {
    columns.push(cursor);
    cursor = addTimelineUnit(cursor, zoom);
  }
  return columns;
}

export function snapDateDelta(pixelDelta: number, zoom: TimelineZoom): number {
  const units: Record<TimelineZoom, number> = { day: 1, week: 7, month: 30, quarter: 90 };
  return Math.round(pixelDelta / ZOOM_DAY_WIDTH[zoom] / units[zoom]) * units[zoom];
}

export function dateToPosition(date: string, rangeStart: string, zoom: TimelineZoom): number {
  return differenceInDays(rangeStart, date) * ZOOM_DAY_WIDTH[zoom];
}

export function taskBarGeometry(
  startDate: string | null,
  dueDate: string | null,
  rangeStart: string,
  zoom: TimelineZoom,
): { x: number; width: number } | null {
  if (!startDate || !dueDate || !parseDateOnly(startDate) || !parseDateOnly(dueDate)) return null;
  if (startDate > dueDate) return null;
  return {
    x: dateToPosition(startDate, rangeStart, zoom),
    width: Math.max((differenceInDays(startDate, dueDate) + 1) * ZOOM_DAY_WIDTH[zoom], 8),
  };
}

export function formatTimelineColumn(date: string, zoom: TimelineZoom): string {
  const parsed = parseDateOnly(date);
  if (!parsed) return date;
  if (zoom === "day") {
    return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  }
  if (zoom === "week") {
    return `Wk ${String(getIsoWeekNumber(parsed))}`;
  }
  if (zoom === "month") {
    return parsed.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
  }
  return `Q${String(Math.floor(parsed.getUTCMonth() / 3) + 1)} ${String(parsed.getUTCFullYear())}`;
}

export function isWeekend(date: string): boolean {
  const parsed = parseDateOnly(date);
  return parsed ? parsed.getUTCDay() === 0 || parsed.getUTCDay() === 6 : false;
}

function getIsoWeekNumber(date: Date): number {
  const copy = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  copy.setUTCDate(copy.getUTCDate() + 4 - (copy.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(copy.getUTCFullYear(), 0, 1));
  return Math.ceil(((copy.getTime() - yearStart.getTime()) / DAY_MS + 1) / 7);
}

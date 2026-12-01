import { isValidDateOnly } from "@repo/shared";

export type WorkingTimeConfig = {
  workingDays: readonly number[];
  startTime: string;
  endTime: string;
  breakEnabled: boolean;
  breakStart: string | null;
  breakEnd: string | null;
};

const TIME_PATTERN = /^(\d{2}):(\d{2})$/;

function parseTime(value: string): number {
  const match = TIME_PATTERN.exec(value);
  const hours = match ? Number(match[1]) : Number.NaN;
  const minutes = match ? Number(match[2]) : Number.NaN;
  if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours > 23 || minutes > 59) {
    throw new RangeError("Working time must use a valid HH:MM value");
  }
  return hours * 60 + minutes;
}

function dateFromString(value: string): Date {
  if (!isValidDateOnly(value)) throw new RangeError("Start date must use YYYY-MM-DD format");
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  return new Date(Date.UTC(year, month - 1, day));
}

function dateToString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function moveToNextDay(date: Date): void {
  date.setUTCDate(date.getUTCDate() + 1);
}

function workingMinutes(config: WorkingTimeConfig): number {
  const start = parseTime(config.startTime);
  const end = parseTime(config.endTime);
  if (start >= end) throw new RangeError("Working time must end after it starts");
  if (
    config.workingDays.length === 0 ||
    config.workingDays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)
  ) {
    throw new RangeError("Select at least one working day from 0 to 6");
  }
  if (!config.breakEnabled) return end - start;
  if (!config.breakStart || !config.breakEnd) {
    throw new RangeError("Enabled breaks require a start and end time");
  }
  const breakStart = parseTime(config.breakStart);
  const breakEnd = parseTime(config.breakEnd);
  if (breakStart < start || breakEnd > end || breakStart >= breakEnd) {
    throw new RangeError("Break must fit inside working time");
  }
  return end - start - (breakEnd - breakStart);
}

export function calculateTaskDueDate(
  startDate: string,
  estimatedMinutes: number,
  config: WorkingTimeConfig,
): string {
  if (!Number.isFinite(estimatedMinutes) || estimatedMinutes < 0) {
    throw new RangeError("Estimated minutes must be a non-negative number");
  }
  if (estimatedMinutes === 0) return dateToString(dateFromString(startDate));

  const minutesPerDay = workingMinutes(config);
  if (minutesPerDay <= 0) throw new RangeError("Working time must contain working minutes");
  const workingDays = new Set(config.workingDays);
  const date = dateFromString(startDate);
  const daysNeeded = Math.max(1, Math.ceil(estimatedMinutes / minutesPerDay));
  const wholeWeeks = Math.floor((daysNeeded - 1) / workingDays.size);
  const advance = date.getUTCDate() + wholeWeeks * 7;
  date.setUTCDate(advance);
  if (!(date.getTime() <= Date.UTC(9999, 11, 31))) throw new RangeError("Due date is out of range");
  let remainingDays = daysNeeded - wholeWeeks * workingDays.size;

  for (let day = 0; day < 7; day += 1) {
    if (workingDays.has(date.getUTCDay())) {
      remainingDays -= 1;
      if (remainingDays === 0 && date.getUTCFullYear() <= 9999) return dateToString(date);
    }
    moveToNextDay(date);
  }
  throw new RangeError("Due date is out of range");
}

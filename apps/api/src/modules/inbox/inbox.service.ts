import type { Database } from "@repo/database";
import { NotFoundError } from "../../lib/errors";
import { createInboxRepository } from "./inbox.repository";
import type { ReminderPreferences } from "./inbox.validation";

function inTimezone(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = formatter.formatToParts(date);
  const value = (key: Intl.DateTimeFormatPartTypes) =>
    parts.find(({ type }) => key === type)?.value;
  return {
    date: `${value("year") ?? ""}-${value("month") ?? ""}-${value("day") ?? ""}`,
    time: `${value("hour") ?? ""}:${value("minute") ?? ""}`,
  };
}

function shift(iso: string, days: number) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function weeklyDate(today: ReturnType<typeof inTimezone>, prefs: ReminderPreferences) {
  const weekday = new Date(`${today.date}T00:00:00Z`).getUTCDay();
  const offset = (weekday - (prefs.weeklySummaryDay + 1) + 7) % 7;
  const days = offset === 0 && today.time < prefs.weeklySummaryTime ? 7 : offset;
  return shift(today.date, -days);
}

type InboxRepository = ReturnType<typeof createInboxRepository>;

async function dueReminders(
  repository: InboxRepository,
  prefs: ReminderPreferences,
  from: string,
  until: string,
) {
  if (!prefs.dueDateRemindersEnabled || prefs.reminderDaysBefore.length === 0) return [];
  const candidates = await repository.assignedBetween(
    from,
    shift(until, Math.max(...prefs.reminderDaysBefore)),
  );
  return candidates.flatMap((task) => {
    const dueDate = task.dueDate;
    if (!dueDate || Number.isNaN(Date.parse(dueDate))) return [];
    return prefs.reminderDaysBefore.flatMap((days) => {
      const date = shift(dueDate, -days);
      if (date < from || date > until) return [];
      return [
        {
          kind: "DUE_DATE",
          taskId: task.taskId,
          projectId: task.projectId,
          dedupeKey: `due:${task.taskId}:${dueDate}:${String(days)}`,
          text: `${task.title} is due ${dueDate}.`,
          createdAt: new Date(`${date}T00:00:00Z`),
        },
      ];
    });
  });
}

export function createInboxService(db: Database, userId: string) {
  const repository = createInboxRepository(db, userId);
  return {
    list: () => repository.list(),
    activity: () => repository.activity(),
    async markRead(id: string) {
      if (!(await repository.markRead(id)))
        throw new NotFoundError("INBOX_ITEM_NOT_FOUND", "Inbox item not found");
      return { read: true };
    },
    async refresh(prefs: ReminderPreferences, now = new Date()) {
      const today = inTimezone(now, prefs.timezone);
      const earliest = prefs.since
        ? inTimezone(new Date(prefs.since), prefs.timezone).date
        : today.date;
      const from = earliest < today.date ? earliest : today.date;
      await repository.insertItems(await dueReminders(repository, prefs, from, today.date));
      const weekly = weeklyDate(today, prefs);
      if (prefs.weeklySummaryEnabled && weekly >= from) {
        const tasks = await repository.assignedBetween(weekly, shift(weekly, 6));
        await repository.insertItems([
          {
            kind: "WEEKLY_SUMMARY",
            dedupeKey: `week:${weekly}`,
            text: `Weekly summary: ${String(tasks.length)} open assigned tasks due for the week of ${weekly}.`,
            createdAt: now,
          },
        ]);
      }
      return { checkedAt: now.toISOString() };
    },
  };
}

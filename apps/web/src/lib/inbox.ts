import { request } from "./api";
import type { Settings } from "./settings/settings.types";

export interface InboxItem {
  id: string;
  projectId: string | null;
  taskId: string | null;
  kind: string;
  text: string;
  createdAt: string;
  readAt: string | null;
}

export interface ActivityItem {
  id: string;
  projectId: string;
  projectName: string;
  text: string;
  createdAt: string;
}

export function listInbox() {
  return request<InboxItem[]>("/api/inbox");
}

export function listActivity() {
  return request<ActivityItem[]>("/api/inbox/activity");
}

export function markInboxItemRead(id: string) {
  return request<{ read: boolean }>(`/api/inbox/${encodeURIComponent(id)}/read`, {
    method: "PATCH",
  });
}

export async function syncInbox(userId: string, settings: Settings) {
  const prefs = settings.notifications;
  if (!prefs.inAppEnabled) return;
  const key = `planie.inbox.last-sync.${userId}`;
  const saved = window.localStorage.getItem(key);
  const since =
    saved && !Number.isNaN(Date.parse(saved)) ? new Date(saved).toISOString() : undefined;
  const { checkedAt } = await request<{ checkedAt: string }>("/api/inbox/refresh", {
    method: "POST",
    body: JSON.stringify({
      since,
      timezone: settings.calendar.timezone,
      dueDateRemindersEnabled: prefs.dueDateRemindersEnabled,
      reminderDaysBefore: prefs.reminderDaysBefore,
      weeklySummaryEnabled: prefs.weeklySummaryEnabled,
      weeklySummaryDay: prefs.weeklySummaryDay,
      weeklySummaryTime: prefs.weeklySummaryTime,
    }),
  });
  window.localStorage.setItem(key, checkedAt);
}

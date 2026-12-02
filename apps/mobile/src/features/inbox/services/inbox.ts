import { z } from "zod";
import { authedRequest } from "@/lib/api/authed";

const inboxItemSchema = z.object({
  id: z.string(),
  projectId: z.string().nullable(),
  taskId: z.string().nullable(),
  kind: z.string(),
  text: z.string(),
  createdAt: z.string(),
  readAt: z.string().nullable(),
});

const activityItemSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  projectName: z.string(),
  text: z.string(),
  createdAt: z.string(),
});

export type InboxItem = z.infer<typeof inboxItemSchema>;
export type ActivityItem = z.infer<typeof activityItemSchema>;

export async function listInbox(signal?: AbortSignal) {
  return authedRequest("/api/inbox", z.array(inboxItemSchema), { signal });
}

export async function listActivity(signal?: AbortSignal) {
  return authedRequest("/api/inbox/activity", z.array(activityItemSchema), { signal });
}

export async function markInboxItemRead(id: string) {
  return authedRequest(
    `/api/inbox/${encodeURIComponent(id)}/read`,
    z.object({ read: z.boolean() }),
    { method: "PATCH" },
  );
}

export async function refreshInbox(input: {
  since?: string;
  timezone?: string;
  dueDateRemindersEnabled?: boolean;
  reminderDaysBefore?: number[];
  weeklySummaryEnabled?: boolean;
  weeklySummaryDay?: number;
  weeklySummaryTime?: string;
}) {
  return authedRequest("/api/inbox/refresh", z.object({ checkedAt: z.string() }), {
    method: "POST",
    body: input,
  });
}

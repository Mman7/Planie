# Planie Inbox

Inbox (`/inbox`) is the signed-in user's list of assignments, comments, accepted invitations, and reminders. Each item has its own read state. Dashboard **Recent activity** shows changes across projects the user can access, including changes that did not generate a personal notification.

## Using Inbox

- Open **Inbox** from the planner navigation. Unread items use bold text. **Mark read** persists the read state without removing the item.
- Select **Open project** on a project-linked item. For a task-linked item, the URL also identifies the task to highlight in the project view.
- Select **Refresh** to check for reminders and reload the latest items. If the reminder check fails, the page still tries to load existing items.
- In **Settings → Notifications**, enable in-app notifications and configure due date reminders and the weekly summary. Save the settings to apply them. Reminder dates and the summary schedule use the time zone in Calendar settings.

Turning off in-app notifications hides the Inbox list and stops browser-triggered reminder checks on that device. Assignments, comments, and accepted invitations still create Inbox items in the database. Dashboard activity uses its own feed.

## What creates a notification

| Kind             | Recipient and trigger                                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `ASSIGNMENT`     | The new assignee when a task is created with an assignee or is reassigned to someone else.                                                  |
| `COMMENT`        | The task's current assignee when another user comments on the task.                                                                         |
| `INVITATION`     | The project owner when someone accepts a project invitation.                                                                                |
| `DUE_DATE`       | The assignee of an eligible task on its due date or a configured number of calendar days before it.                                         |
| `WEEKLY_SUMMARY` | The signed-in user. It counts eligible assigned tasks due during the seven days starting on the configured summary day, including that day. |

The same eligibility rules apply to due date reminders and weekly counts. A task must be assigned to the user, have a due date in the relevant range, and belong to a project the user can currently access. Completed and cancelled tasks and tasks in archived projects are excluded.

## Reminder delivery

The open web app checks for reminders when the visible planner mounts, when its tab becomes visible, and every 60 seconds while visible. Opening or refreshing Inbox also initiates a check. The configured weekly day and time make a summary eligible on the next qualifying check. A browser tab does not need to be open at the exact scheduled time.

The browser stores the last successful check per account in local storage. On the first check, the server considers the current local calendar date. Later checks consider the dates from the previous check through today, inclusive. Due date reminders can catch up across that range. Each check considers only the latest scheduled weekly summary whose configured time has passed. If that summary's date is outside the range, the check skips it.

The database deduplicates reminders per user. A due date reminder is keyed by task ID, due date, and days before. A weekly summary is keyed by its scheduled date. This allows repeated checks and overlapping checks from different devices without creating duplicate reminder rows. Notification preferences and the last-check time are stored on each device. Generated items and their read state are stored in D1 and shared across the user's sessions.

## API

All four endpoints use the signed-in user's Better Auth session and the [standard API response envelope](../api/api-reference.md#response-format). Inbox items are private to their recipient. Project-linked items and Dashboard activity are filtered by current project access. Marking a missing, foreign, or no-longer-visible item as read returns `404` with `INBOX_ITEM_NOT_FOUND`.

| Method and route            | Response data                                                                                                                                                               |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/inbox`            | Up to 100 visible Inbox items, newest first. Each includes `id`, `kind`, `text`, `createdAt`, `readAt`, and nullable `projectId` and `taskId`. `readAt: null` means unread. |
| `PATCH /api/inbox/:id/read` | `{ "read": true }` after recording the read timestamp. No request body is needed.                                                                                           |
| `POST /api/inbox/refresh`   | `{ "checkedAt": "<ISO timestamp>" }` after evaluating reminders. Fetch the Inbox list separately to display any new items.                                                  |
| `GET /api/inbox/activity`   | Up to 15 recent project activity entries, newest first. Each includes `id`, `projectId`, `projectName`, `text`, and `createdAt`.                                            |

Example request body for `POST /api/inbox/refresh`.

```json
{
  "timezone": "Asia/Kuala_Lumpur",
  "since": "2026-11-30T00:00:00.000Z",
  "dueDateRemindersEnabled": true,
  "reminderDaysBefore": [0, 1],
  "weeklySummaryEnabled": true,
  "weeklySummaryDay": 0,
  "weeklySummaryTime": "09:00"
}
```

Omit `since` on the first check. `reminderDaysBefore` accepts integers from `0` through `30`. An empty array disables due date reminder generation for that check. `weeklySummaryDay` runs from `0` for Monday through `6` for Sunday. `weeklySummaryTime` uses a 24-hour `HH:mm` value in the supplied time zone.

## Implementation and verification

- The [Inbox API module](../../apps/api/src/modules/inbox) validates the session and reminder options, computes reminder dates, and reads and writes D1 with Drizzle.
- [Migration 0012](../../packages/database/drizzle/migrations/0012_sour_the_hunter.sql) creates `inbox_items` and `project_activity`. Its triggers generate assignment, comment, and invitation items on writes. Separate triggers log task, phase, and milestone additions, deletions, and selected updates, plus changes to a project's name, status, or owner.
- The [Inbox view](../../apps/web/src/components/planner/inbox/InboxView.tsx), [sync hook](../../apps/web/src/hooks/inbox/useInboxSync.ts), and [browser API client](../../apps/web/src/lib/inbox.ts) handle rendering, refresh, and the local last-check time.

Apply local migrations using `pnpm db:migrate:local` before trying the feature. The D1-backed Inbox test covers catch-up, deduplication, read ownership, and a project activity trigger. Run it from the repository root.

```bash
pnpm --filter api test src/modules/planning/__tests__/planning-extras.service.test.ts -t "catches up on missed reminders"
```

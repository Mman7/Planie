# Settings and account

Open **Settings** (`/settings`) to edit your profile and planner preferences, check Gemini connectivity, or manage your account. Use **Save changes** to apply edits to Profile, Workspace, Working time, Calendar, and Notifications. Password changes, signing out, and account deletion have their own actions in **Account**.

## Where settings are saved

| Section       | Storage and behavior                                                                                                                                                                     |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profile       | Your display name is saved to your Better Auth account. Your email comes from the signed-in account and is read-only in Settings.                                                        |
| Workspace     | Name, description, and default project and task views are browser-local preferences.                                                                                                     |
| Working time  | Working days, hours, and break settings are browser-local preferences supplied to Assistant when sending a message. They affect requested due date calculations.                         |
| Calendar      | Time zone, week start, default view, and visibility filters are browser-local preferences. The time zone also controls when Inbox reminders become eligible.                             |
| Notifications | In-app visibility, due date offsets, and weekly summary preferences are browser-local. Generated items and their read state are saved in D1.                                             |
| AI provider   | The Worker supplies the Gemini configuration. **Check connection** runs a small authenticated request through the AI playground and reports the result for the current Settings session. |
| Account       | Password and session actions use Better Auth. Account deletion runs through the authenticated account API.                                                                               |

The browser stores validated preferences under `planie.preferences.v1.<userId>`. A different browser profile or cleared storage starts with defaults. The same browser keeps separate preferences for each signed-in account. Defaults include Monday–Friday working days from `09:00` to `17:00`, the browser's detected time zone, due reminders on the due date and one day before, and a Monday summary at `09:00`.

See [Scheduling engine](./scheduling-engine.md#working-time-and-due-dates) for date calculation and [Inbox](./inbox.md#reminder-delivery) for notification delivery. The [AI development guide](./ai-development.md#configure-gemini) covers server-side Gemini configuration.

## Password and sessions

In **Account**, open the password dialog and enter your current password and the new password. The client requests revocation of other sessions when the password changes. **Sign out** ends the current session and returns you to the login page. Save any pending settings edits before signing out.

## Delete your account

1. Transfer any project you own that has other members, including archived projects. See [Project collaboration](./project-collaboration.md#change-access-or-transfer-ownership).
2. Open **Account → Delete account**, enter your current password, type `DELETE`, and confirm **Permanently delete account**.
3. After deletion succeeds, the app returns you to login. Account deletion removes personal projects. Projects owned by other users remain in place and your task assignments in them are cleared.

`DELETE /api/account` requires the signed-in session and a JSON body with `password` and `confirmation: "DELETE"`. It returns `{ "deleted": true }` in the [standard API response envelope](../api/api-reference.md#response-format). An incorrect current password returns `400` with `INVALID_PASSWORD`. A shared project still owned by the caller returns `409` with `TRANSFER_PROJECTS_FIRST`.

## Source and verification

- The [settings store](../../apps/web/src/lib/settings/settings.store.ts) tracks saved and draft values. The [device settings repository](../../apps/web/src/lib/settings/settings.repository.ts) merges local preferences with the signed-in profile and validates saved edits.
- The [account service](../../apps/api/src/modules/auth/account.service.ts) verifies the password. The [account repository](../../apps/api/src/modules/auth/account.repository.ts) checks for remaining shared ownership and clears task assignments as part of the deletion batch.

Run the account deletion and per-account preference checks from the repository root.

```bash
pnpm --filter api test src/modules/planning/__tests__/planning-extras.service.test.ts -t "requires ownership transfer before deleting an account"
pnpm --filter web exec playwright test e2e/assistant.spec.ts --grep "device preferences survive reload"
```

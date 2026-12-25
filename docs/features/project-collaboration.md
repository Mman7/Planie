# Project collaboration

Planie projects have one owner and can have multiple editors and viewers. Open **Project members** to see who has access. On an active project, the owner manages access from the project's **Settings** tab.

## Roles and permissions

| Action on an active project                                   | Owner | Editor | Viewer |
| ------------------------------------------------------------- | ----- | ------ | ------ |
| View the project, plan, and member list                       | Yes   | Yes    | Yes    |
| Edit the plan, including phases, tasks, and dependencies      | Yes   | Yes    | —      |
| Edit project settings or archive and delete the project       | Yes   | —      | —      |
| Create or revoke invitations, change roles, or remove members | Yes   | —      | —      |
| Transfer project ownership                                    | Yes   | —      | —      |

Feature-specific rules still apply. For example, editing or deleting a task comment requires its author. Archived projects are readable by existing members. While a project is archived, the owner can restore it, revoke unused invitations through the API, or transfer ownership. Restore the project before inviting new members, changing roles, or removing members.

## Invite a member

1. In **Project members**, choose **Editor** or **Viewer** and select **Generate invitation link**.
2. Share the generated `/invite/<token>` link with the recipient. The link is single-use, expires after seven days, and can be used by the first eligible signed-in recipient who accepts it.
3. The recipient opens the link and selects **Accept invitation**. Planie opens the project with the granted role. The project owner receives an [Inbox notification](./inbox.md).

Select **Revoke link** to invalidate the unused link displayed in the panel. To withdraw access after acceptance, remove the member. An invitation returns `INVITATION_UNAVAILABLE` if it is invalid, expired, used, or revoked, or if the project is archived or the recipient already has access.

## Change access or transfer ownership

- Changing a member's role takes effect when the update succeeds.
- Removing a member revokes project access and clears their task assignments in that project. The tasks remain in the project.
- To transfer ownership, choose an existing member and confirm **Transfer ownership**. The recipient becomes the owner, the previous owner becomes an editor, and the project's existing invitation links are invalidated.
- Account deletion requires transferring any project you own that has other members, including archived projects. See [Settings and account](./settings-and-account.md#delete-your-account).

## API

All routes require the signed-in user's Better Auth session and use the [standard API response envelope](../api/api-reference.md#response-format). Here `:memberId` is the member's user ID.

| Method and route                                           | Request and result                                                                                       |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `GET /api/projects/:projectId/members`                     | Lists members with `id`, `name`, and `role`, with the owner first.                                       |
| `POST /api/projects/:projectId/invitations`                | Accepts `{ "role": "EDITOR" }` or `{ "role": "VIEWER" }`. Returns `token` and `expiresAt` with HTTP 201. |
| `POST /api/invitations/:token/accept`                      | Returns `{ "projectId": "…" }`.                                                                          |
| `DELETE /api/projects/:projectId/invitations/:token`       | Revokes an unused invitation and returns `{ "revoked": true }`.                                          |
| `PATCH /api/projects/:projectId/members/:memberId`         | Accepts an `EDITOR` or `VIEWER` role and returns the member's `id` and `role`.                           |
| `DELETE /api/projects/:projectId/members/:memberId`        | Removes the member and returns their `id`.                                                               |
| `POST /api/projects/:projectId/members/:memberId/transfer` | Transfers ownership and returns the project's `id`.                                                      |

The owner's user ID is stored on `projects.owner_id`. `project_members` grants editor or viewer access, and `project_invitations` records link roles, expiry, and redemption. The API checks project access on reads and rechecks authorization in write conditions. The [collaboration module](../../apps/api/src/modules/collaboration) implements invitation redemption, membership changes, and ownership transfer.

Run the D1-backed role and invitation test from the repository root.

```bash
pnpm --filter api test src/modules/planning/__tests__/planning-extras.service.test.ts -t "enforces roles from invitation through ownership transfer"
```

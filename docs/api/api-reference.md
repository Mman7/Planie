# API Reference

This document covers the HTTP API exposed by `apps/api`. The API runs locally at
`http://localhost:8787`; use the same path with your deployed Worker URL in other
environments.

## Authentication

Project, planning, and AI endpoints require a signed-in Better Auth session. Send
the session cookie with each request. The web app does this automatically; API
clients such as Postman must retain the cookie returned by the auth endpoints.
The request examples below omit the `Cookie` header for readability; include
your signed-in session cookie when calling them.

| Method        | Path           | Purpose                                                  |
| ------------- | -------------- | -------------------------------------------------------- |
| `GET`         | `/api/auth/me` | Return the current user, or `401` if there is no session |
| `GET`, `POST` | `/api/auth/*`  | Better Auth email/password and session endpoints         |

The health endpoint does not require a session. AI routes and their request
examples are documented in [AI Features and Development Guide](../features/ai-development.md).

For browser access, set `CORS_ORIGIN` to the exact web app origin. Browser writes
from that origin or the API's own origin are accepted. An authenticated API
client can send requests without a browser `Origin` header.

## Response format

Successful responses with a body use this envelope:

```json
{
  "success": true,
  "data": { "...": "..." },
  "message": "Optional operation message"
}
```

Delete routes return the status or response body documented for the feature.
Errors use a consistent shape:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request data is invalid"
  }
}
```

Invalid request bodies or query parameters return `400`; missing sessions return
`401`; missing resources return `404`; domain conflicts such as invalid date
ranges or dependency cycles return `409`. Browser mutations from other origins
return `403` with `ORIGIN_NOT_ALLOWED`. Request bodies above 96 KiB return `413`
with `REQUEST_TOO_LARGE`. The project transformation routes use smaller limits.

Project transformation errors use the same envelope. The `error` object can
also include these fields:

- `category`: the kind of failure.
- `recoverable`: whether the request may succeed after the issue is addressed.
- `retryAttempted`: whether the server tried the request again.
- `operation` and `targetId`: the operation and project item involved, when known.
- `suggestedAction`: a next step, when one is available.

For example, if someone changes the project while a proposal is waiting for
confirmation, the API reports `STALE_PROPOSAL`. Its category is
`CONCURRENCY_CONFLICT`, and its suggested action is to create a new proposal
from the updated project.

| Category | Meaning |
| --- | --- |
| `REQUEST_INVALID` | The request is missing or contains invalid data. |
| `CONTEXT_INCOMPLETE` | A project or target item could not be found. |
| `UNSUPPORTED_OPERATION` | The requested change is not supported. |
| `POLICY_VIOLATION` | The proposed change breaks an operation rule. |
| `PROPOSAL_SCHEMA_INVALID` | The generated proposal has an invalid shape. |
| `INTENT_COMPLIANCE_FAILED` | The request or target needs clarification. |
| `DOMAIN_INVARIANT_FAILED` | The proposal would violate a project rule. |
| `CONCURRENCY_CONFLICT` | The project changed while the proposal was pending. |
| `BACKEND_INTERNAL_ERROR` | The server could not complete the request. |

Optional fields vary by error. Use `code` for specific error handling; the
other fields provide context and guidance.

Assistant turns, project transformation generation, and AI Playground share a
per-account limit of 20 requests per UTC minute. Excess requests return `429`
with `AI_REQUEST_LIMIT` and a `Retry-After` header in seconds.

## Health

| Method | Path          | Purpose                       |
| ------ | ------------- | ----------------------------- |
| `GET`  | `/api/health` | Check API and D1 connectivity |

The response data is `{ "status": "healthy", "database": "connected" }`.

## Projects

Project reads are scoped to the signed-in owner or member. Project settings and
destructive project actions require an owner. See [Project collaboration](../features/project-collaboration.md).

| Method   | Path                            | Purpose                                                     |
| -------- | ------------------------------- | ----------------------------------------------------------- |
| `GET`    | `/api/projects`                 | List projects, with filters and pagination                  |
| `POST`   | `/api/projects`                 | Create a project                                            |
| `GET`    | `/api/projects/:projectId`      | Get one project                                             |
| `GET`    | `/api/projects/:projectId/plan` | Read the project's phases, tasks, and dependencies together |
| `PATCH`  | `/api/projects/:projectId`      | Update supplied project fields                              |
| `DELETE` | `/api/projects/:projectId`      | Delete a project (`204`)                                    |

List query parameters:

| Parameter   | Accepted values                                          | Default     |
| ----------- | -------------------------------------------------------- | ----------- |
| `status`    | `PLANNING`, `ACTIVE`, `ON_HOLD`, `COMPLETED`, `ARCHIVED` | —           |
| `priority`  | `LOW`, `MEDIUM`, `HIGH`, `URGENT`                        | —           |
| `page`      | Integer, at least `1`                                    | `1`         |
| `limit`     | Integer from `1` to `100`                                | `20`        |
| `sort`      | `createdAt`, `updatedAt`, `name`, `dueDate`              | `updatedAt` |
| `direction` | `asc`, `desc`                                            | `desc`      |

The list's `data` contains `items`, `total`, `page`, and `limit`.

The combined plan's `data` contains `phases`, `tasks`, and `dependencies` from one
D1 batch. A missing project or a project outside the caller's membership returns `404`.

Create and update bodies accept `name`, `description`, `color`, `icon`,
`status`, `priority`, `startDate`, and `dueDate`. For example:

```http
POST /api/projects
Content-Type: application/json

{
  "name": "Website refresh",
  "description": "Plan and deliver the new marketing site.",
  "status": "PLANNING",
  "priority": "HIGH",
  "startDate": "2026-12-01",
  "dueDate": "2027-02-15"
}
```

Dates use the `YYYY-MM-DD` format. A project's start date cannot be later than
its due date. On `PATCH`, send only fields to change; setting `startDate` or
`dueDate` to `null` clears that date.

## Phases

Phases belong to a project and are returned in position order.

| Method   | Path                                       | Purpose                      |
| -------- | ------------------------------------------ | ---------------------------- |
| `GET`    | `/api/projects/:projectId/phases`          | List phases                  |
| `POST`   | `/api/projects/:projectId/phases`          | Create a phase               |
| `GET`    | `/api/projects/:projectId/phases/:phaseId` | Get a phase                  |
| `PATCH`  | `/api/projects/:projectId/phases/:phaseId` | Update supplied phase fields |
| `DELETE` | `/api/projects/:projectId/phases/:phaseId` | Delete a phase (`204`)       |
| `PATCH`  | `/api/projects/:projectId/phases/reorder`  | Set phase order              |

Phase bodies accept `name`, `description`, `position`, `startDate`, `dueDate`,
`endDate`, and `isOnHold`. `dueDate` is the API name returned for the stored
phase end date; `endDate` is also accepted in create and update bodies. Dates
may be `null`. Reorder phases with:

```json
{ "phaseIds": ["phase-id-1", "phase-id-2"] }
```

Include every phase ID in the project exactly once. Deleting a phase moves its
tasks to the unassigned list by clearing their `phaseId`.

## Tasks

| Method   | Path                                     | Purpose                     |
| -------- | ---------------------------------------- | --------------------------- |
| `GET`    | `/api/projects/:projectId/tasks`         | List tasks                  |
| `POST`   | `/api/projects/:projectId/tasks`         | Create a task               |
| `GET`    | `/api/projects/:projectId/tasks/:taskId` | Get a task                  |
| `PATCH`  | `/api/projects/:projectId/tasks/:taskId` | Update supplied task fields |
| `DELETE` | `/api/projects/:projectId/tasks/:taskId` | Delete a task (`204`)       |

Task bodies accept `phaseId`, `assigneeId`, `title`, `description`, `status`,
`priority`, `startDate`, `dueDate`, `estimatedMinutes`, `actualMinutes`, and
`position`. A task may have no phase (`phaseId: null`). Status values are
`TODO`, `IN_PROGRESS`, `IN_REVIEW`, `COMPLETED`, and `CANCELLED`; priorities are
`LOW`, `MEDIUM`, `HIGH`, and `URGENT`. Dates use `YYYY-MM-DD`, and start must
not be later than due. On `PATCH`, date fields may be set to `null` to clear
them.

Completing a task sets `completedAt`. Repeating the completed status preserves
that timestamp. Moving the task out of `COMPLETED` clears it.

## Dependencies

Dependencies are directed: if task A depends on task B, use A's ID as
`:taskId` and B's ID as `dependsOnTaskId`.

| Method   | Path                                                  | Purpose                   |
| -------- | ----------------------------------------------------- | ------------------------- |
| `GET`    | `/api/projects/:projectId/dependencies`               | List project dependencies |
| `POST`   | `/api/projects/:projectId/tasks/:taskId/dependencies` | Add a dependency          |
| `DELETE` | `/api/projects/:projectId/tasks/:taskId/dependencies` | Remove a dependency       |

Add or remove a dependency with this JSON body:

```json
{ "dependsOnTaskId": "prerequisite-task-id" }
```

Both tasks must belong to the project. Self-dependencies, duplicate edges, and
cycles are rejected with a conflict response.

## Examples and source of truth

The [Assistant](../features/assistant.md), [Inbox](../features/inbox.md), [project collaboration](../features/project-collaboration.md),
[project templates](../features/project-templates.md), and [Settings and account](../features/settings-and-account.md)
guides document those feature APIs.

Other registered project routes include phase and task reordering, milestones,
task comments, project labels, and task time entries. The API also registers
project invitations and membership, account deletion, inbox/activity, templates,
AI transformations, and the AI playground. These routes are implemented under
`apps/api/src/modules/`; this reference currently focuses on core projects and
planning plus the linked feature guides. Check the route modules and
`postman/openapi.yaml` when adding or changing endpoints. The OpenAPI document
is the source for the generated Postman collection and should describe every
public route.

The root [README](../../README.md) explains local setup and includes instructions
for generating and importing the Postman collection. The full request
validation rules live in
[`project.validation.ts`](../../apps/api/src/modules/projects/project.validation.ts)
and [`planning.validation.ts`](../../apps/api/src/modules/planning/planning.validation.ts).
The route handlers are registered in `apps/api/src/modules/projects/project.routes.ts`
and `apps/api/src/modules/planning/planning.routes.ts`.

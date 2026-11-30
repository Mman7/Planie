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

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/auth/me` | Return the current user, or `401` if there is no session |
| `GET`, `POST` | `/api/auth/*` | Better Auth email/password and session endpoints |

The health endpoint does not require a session. AI routes and their request
examples are documented in [AI Features and Development Guide](./ai-development.md).

## Response format

Successful responses with a body use this envelope:

```json
{
  "success": true,
  "data": { "...": "..." },
  "message": "Optional operation message"
}
```

Delete operations return `204 No Content`. Errors use a consistent shape:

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
ranges or dependency cycles return `409`.

## Health

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Check API and D1 connectivity |

The response data is `{ "status": "healthy", "database": "connected" }`.

## Projects

All project routes are scoped to the signed-in owner.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/projects` | List projects, with filters and pagination |
| `POST` | `/api/projects` | Create a project |
| `GET` | `/api/projects/:projectId` | Get one project |
| `PATCH` | `/api/projects/:projectId` | Update supplied project fields |
| `DELETE` | `/api/projects/:projectId` | Delete a project (`204`) |

List query parameters:

| Parameter | Accepted values | Default |
| --- | --- | --- |
| `status` | `PLANNING`, `ACTIVE`, `ON_HOLD`, `COMPLETED`, `ARCHIVED` | — |
| `priority` | `LOW`, `MEDIUM`, `HIGH`, `URGENT` | — |
| `page` | Integer, at least `1` | `1` |
| `limit` | Integer from `1` to `100` | `20` |
| `sort` | `createdAt`, `updatedAt`, `name`, `dueDate` | `updatedAt` |
| `direction` | `asc`, `desc` | `desc` |

The list's `data` contains `items`, `total`, `page`, and `limit`.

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

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/projects/:projectId/phases` | List phases |
| `POST` | `/api/projects/:projectId/phases` | Create a phase |
| `GET` | `/api/projects/:projectId/phases/:phaseId` | Get a phase |
| `PATCH` | `/api/projects/:projectId/phases/:phaseId` | Update supplied phase fields |
| `DELETE` | `/api/projects/:projectId/phases/:phaseId` | Delete a phase (`204`) |
| `PATCH` | `/api/projects/:projectId/phases/reorder` | Set phase order |

Phase bodies accept `name`, `description`, `position`, `startDate`, `dueDate`,
`endDate`, and `isOnHold`. `dueDate` is the API name returned for the stored
phase end date; `endDate` is also accepted in create and update bodies. Dates
may be `null`. Reorder phases with:

```json
{ "phaseIds": ["phase-id-1", "phase-id-2"] }
```

The IDs must be unique and belong to the project.

## Tasks

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/projects/:projectId/tasks` | List tasks |
| `POST` | `/api/projects/:projectId/tasks` | Create a task |
| `GET` | `/api/projects/:projectId/tasks/:taskId` | Get a task |
| `PATCH` | `/api/projects/:projectId/tasks/:taskId` | Update supplied task fields |
| `DELETE` | `/api/projects/:projectId/tasks/:taskId` | Delete a task (`204`) |

Task bodies accept `phaseId`, `assigneeId`, `title`, `description`, `status`,
`priority`, `startDate`, `dueDate`, `estimatedMinutes`, `actualMinutes`, and
`position`. A task may have no phase (`phaseId: null`). Status values are
`TODO`, `IN_PROGRESS`, `IN_REVIEW`, `COMPLETED`, and `CANCELLED`; priorities are
`LOW`, `MEDIUM`, `HIGH`, and `URGENT`. Dates use `YYYY-MM-DD`, and start must
not be later than due. On `PATCH`, date fields may be set to `null` to clear
them.

## Dependencies

Dependencies are directed: if task A depends on task B, use A's ID as
`:taskId` and B's ID as `dependsOnTaskId`.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/projects/:projectId/dependencies` | List project dependencies |
| `POST` | `/api/projects/:projectId/tasks/:taskId/dependencies` | Add a dependency |
| `DELETE` | `/api/projects/:projectId/tasks/:taskId/dependencies` | Remove a dependency |

Add or remove a dependency with this JSON body:

```json
{ "dependsOnTaskId": "prerequisite-task-id" }
```

Both tasks must belong to the project. Self-dependencies, duplicate edges, and
cycles are rejected with a conflict response.

## Examples and source of truth

The root [README](../README.md) explains local setup and includes instructions
for generating and importing the Postman collection. The full request
validation rules live in
[`project.validation.ts`](../apps/api/src/modules/projects/project.validation.ts)
and [`planning.validation.ts`](../apps/api/src/modules/planning/planning.validation.ts).
The route handlers are registered in `apps/api/src/modules/projects/project.routes.ts`
and `apps/api/src/modules/planning/planning.routes.ts`.

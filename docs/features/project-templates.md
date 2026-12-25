# Project templates

Open **Templates** (`/templates`) to create a project from a reusable plan. The built-in starters are **Product launch**, **Website redesign**, and **Team event**. Saved templates belong to the account that created them.

## Save or use a template

1. To save a template, choose a project you own, enter a template name, and select **Save private template**.
2. To create a project, select **Use template** on a built-in or saved template. The new project opens under your account and initially uses the template's name. API callers can supply a different project name.
3. To remove a saved template, select **Delete** and confirm. Projects already created from that template are independent copies.

Use **Create without a template** to open the standard project creation form.

## What the new project contains

| Area         | What the template carries over                                                                                                     |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| Project      | The project description. The new project uses the template name or the supplied override.                                          |
| Phases       | Names, descriptions, and relative order.                                                                                           |
| Tasks        | Titles, descriptions, relative order, phase placement, priority, and estimated minutes. Tasks outside a phase stay outside phases. |
| Dependencies | Relationships between copied tasks. The API remaps the endpoints to the new task IDs.                                              |

The copy starts with fresh project, phase, and task IDs. The project starts in `PLANNING` with `MEDIUM` priority, and its tasks start in `TODO`. The project, phases, and tasks start without dates. Source assignments, members, milestones, comments, labels, and logged time are outside the saved plan. A saved template is a snapshot of the fields above, so later changes to the source project require saving a new template to capture them.

## API and persistence

All routes require the signed-in user's Better Auth session. Responses use the [standard API response envelope](../api/api-reference.md#response-format).

| Method and route                   | Request and result                                                                                                                |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/templates`               | Lists built-in templates and the caller's saved templates. Each item has `id`, `name`, `description`, `taskCount`, and `builtIn`. |
| `POST /api/templates`              | Accepts `{ "projectId": "…", "name": "…" }` for a project the caller owns. Returns the template's `id` and `name` with HTTP 201.  |
| `POST /api/templates/:id/projects` | Accepts `{}` or `{ "name": "…" }`. Returns the new project's `id` with HTTP 201.                                                  |
| `DELETE /api/templates/:id`        | Deletes a saved template owned by the caller and returns its `id`.                                                                |

Names are trimmed and must be 1–200 characters. An unavailable source project returns `PROJECT_NOT_FOUND`. A missing or inaccessible template returns `TEMPLATE_NOT_FOUND`. The same template error is used when attempting to delete a built-in starter.

Built-in plans are defined in [starter-templates.ts](../../apps/api/src/modules/templates/starter-templates.ts). Saved plans use the same validated JSON shape and are stored in `project_templates`. The [template repository](../../apps/api/src/modules/templates/template.repository.ts) creates the project and its plan in one D1 batch.

Run the D1-backed copy and privacy test from the repository root.

```bash
pnpm --filter api test src/modules/planning/__tests__/planning-extras.service.test.ts -t "copies dependencies into a clean project"
```

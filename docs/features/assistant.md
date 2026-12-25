# Planie Assistant

Planie Assistant is the project-management copilot available at `/assistant`. It keeps conversations in D1, uses the signed-in user's selected project as context, and requires confirmation before applying project changes.

For how the full Assistant differs from project transformation and how Web/Mobile requests flow, see the [AI system overview](./ai-system-overview.md).

Opening a conversation sets `?conversation=ID` on `/assistant`. The link restores the selected conversation after a refresh or when opened from a bookmark.

## What it does

- Starts conversations with or without a project.
- Keeps conversation history and supports follow-up questions.
- Retrieves bounded project context instead of sending the whole database to Gemini on every turn.
- Reports deterministic progress, overdue work, blocked tasks, upcoming deadlines, schedule conflicts, and risk indicators.
- Proposes task and phase changes for review.
- Applies confirmed changes through the existing planning data model and Scheduling Engine.
- Streams tool progress and the final response when the client requests `text/event-stream`.

The Assistant can answer questions and make proposals. It never applies a mutating operation directly from an AI response.

The shared context preparation, data protection boundaries, and model-output validation flow are documented in the [AI data pipeline](./ai-data-pipeline.md). The complete request lifecycle is in [AI Agent Data Flow](./ai-agent-data-flow.md), and prompt/behavior rules are in [AI Behavior and Prompt Architecture](./ai-agent-behavior-and-prompts.md).

## Local setup

Run the normal local services from the repository root:

```powershell
pnpm db:migrate:local
pnpm dev:api
pnpm dev:web
```

Configure Gemini in `apps/api/.dev.vars`:

```text
GEMINI_API_KEY=your-key
GEMINI_MODEL=gemini-3.5-flash-lite
```

`GEMINI_MODEL` is optional. The provider keeps model selection centralized and has fallback models for structured generation. The API key remains server-side.

## Conversation API

All Assistant endpoints require the authenticated Better Auth session cookie. Responses use the standard API envelope documented in [api-reference.md](../api/api-reference.md).

| Method   | Route                                                             | Purpose                                           |
| -------- | ----------------------------------------------------------------- | ------------------------------------------------- |
| `GET`    | `/api/assistant/conversations`                                    | List or search the signed-in user's conversations |
| `POST`   | `/api/assistant/conversations`                                    | Create a conversation                             |
| `GET`    | `/api/assistant/conversations/:id`                                | Get one owned conversation                        |
| `PATCH`  | `/api/assistant/conversations/:id`                                | Rename or change project context                  |
| `DELETE` | `/api/assistant/conversations/:id`                                | Delete a conversation and its messages            |
| `GET`    | `/api/assistant/conversations/:id/messages`                       | Read the newest message page                      |
| `GET`    | `/api/assistant/conversations/:id/messages?before=MESSAGE_ID`     | Read an older page                                |
| `POST`   | `/api/assistant/conversations/:id/messages`                       | Save a user message and generate a response       |
| `POST`   | `/api/assistant/conversations/:id/proposals/:proposalId/decision` | Confirm or reject a proposal                      |

Pass `q` to search titles and message text. The response contains `items` and `nextCursor`. The default page size is 20 and `limit` accepts 1–50. Pass `nextCursor` as `before` with the same search query to read the next page. A result has `matchedInMessage: true` when only its messages matched.

Create a conversation with an optional project:

```json
{
  "title": "Release planning",
  "projectId": "project-id"
}
```

Send a message with a client-generated UUID. Reusing the same `requestId` is idempotent for an already completed response.

User messages retain their project context and turn options. If a request is interrupted,
opening the conversation again exposes the saved user message as retryable; retrying reuses
the same `requestId` so the server can either return the completed response or atomically
take over an expired turn lease.

```json
{
  "requestId": "1d7d0f4e-6d9c-4c8e-8dc4-5a1e1e3bbf52",
  "content": "Which tasks are blocking my progress?",
  "timezone": "Asia/Kuala_Lumpur",
  "workingTime": {
    "workingDays": [0, 1, 2, 3, 4],
    "startTime": "09:00",
    "endTime": "17:00",
    "breakEnabled": false,
    "breakStart": null,
    "breakEnd": null
  }
}
```

Use `Accept: text/event-stream` to receive progress events. The stream emits `progress`, then `complete`, or `failure`.

```text
event: progress
data: {"tool":"get_blocked_tasks"}

event: complete
data: {"id":"message-id","messageType":"TEXT", ...}
```

## Project context and tools

The backend loads only a project the signed-in user currently has access to. Viewers can use read context. Applying a proposal requires current edit access. The backend sends Gemini a compact overview, deterministic metrics, relevant ranked tasks, recent conversation context, and any validated read-tool results. Task results are paginated and capped. Project records are treated as untrusted data in the system prompt.

History context includes up to 16 recent messages and four recent read-tool results from the same project scope. Once 16 older messages are available, the Assistant uses the provider to create or update a stored summary. It continues with the existing summary and recent messages if summarization fails. Full messages remain available through history pagination.

Read-only tools are registered in `apps/api/src/modules/assistant/assistant.tools.ts`:

- `get_project_overview`
- `get_project_progress`
- `get_project_tasks`
- `get_task_details`
- `get_phase_details`
- `get_blocked_tasks`
- `analyze_project_risks`
- `get_upcoming_deadlines`

Metrics are calculated by the backend. Cancelled tasks are excluded from progress calculations, and the existing shared progress rules remain the source of truth.

## Proposal lifecycle

Mutating requests use this flow:

1. The Assistant returns an `ACTION_PROPOSAL` message.
2. The server validates operation schemas, ownership, dates, phases, dependencies, and cycles.
3. The UI renders a structured preview.
4. The user confirms or rejects the preview.
5. The server checks expiry, conversation ownership, project revision, and the proposal snapshot again.
6. Confirmed changes are applied in a single D1 batch.

Proposals expire after 15 minutes. Every project mutation increments `projects.assistant_revision`, so a proposal becomes stale after a concurrent project edit. Duplicate confirmations are idempotent. A failed batch leaves the receipt and project data unchanged.

Task operations support creating, updating, and deleting tasks. Phase operations support creating and updating phases. Task dates are optional unless the user explicitly requests scheduling. When `calculateDueDate` is requested, the Scheduling Engine calculates the date using the supplied working time and prerequisite dates. Phase dates remain independent from task dates.

Deleting a completed task requires an explicit `acknowledgeDeletion: true` decision. The UI displays a destructive-action warning before enabling confirmation.

Decision body:

```json
{
  "decision": "confirm",
  "acknowledgeDeletion": false
}
```

## Persistence

The database package defines:

- `assistant_conversations`, owned by `userId` with nullable `projectId`.
- `assistant_messages`, linked to conversations with role, message type, content, request ID, metadata, and timestamps.
- `assistant_conversation_summaries`, with a rolling summary for each conversation and project scope.
- `assistant_tool_calls`, with each tool invocation and its result attached to the originating user message. The history API includes them in the message's `toolCalls` field.
- `projects.assistant_revision`, used for stale-proposal protection.

Deleting a conversation cascades to its messages and does not delete the project. Every repository operation applies conversation ownership checks. Message metadata contains tool usage, proposal details, and safe error codes. Provider keys and secrets are never stored in messages.

## Code layout

Backend code lives in `apps/api/src/modules/assistant/`:

- `assistant.routes.ts` registers routes.
- `assistant.controller.ts` handles HTTP and SSE responses.
- `assistant.service.ts` coordinates conversation use cases.
- `assistant.repository.ts` owns D1 persistence.
- `assistant.context.ts` builds bounded project context and deterministic analysis.
- `assistant.tools.ts` defines validated read tools and the proposal tool.
- `assistant.actions*.ts` validates and builds project deltas.
- `assistant.schedule.ts` integrates the pure Scheduling Engine.
- `assistant.proposals.service.ts` validates and applies decisions.

The web feature lives in `apps/web/src/components/planner/assistant/` and contains the conversation sidebar, composer, Markdown message renderer, proposal card, streaming client, and React Query state.

## Testing and checks

Run the relevant checks from the repository root:

```powershell
pnpm --filter api test
pnpm --filter api typecheck
pnpm --filter web exec tsc --noEmit
pnpm --filter web test:e2e
pnpm lint
```

The API tests cover ownership isolation, context bounds, provider failures, tool loops, proposal expiry, stale proposals, duplicate confirmation, destructive confirmation, transaction rollback, dependency cycles, pagination, and Scheduling Engine integration. Playwright covers the responsive desktop and mobile conversation flow, proposal confirmation, rename, reopen, and deletion.

# Planie Assistant

For how the full Assistant fits alongside project transformations and the playground, see the [AI system overview](./ai-system-overview.md).

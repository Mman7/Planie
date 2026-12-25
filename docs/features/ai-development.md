# AI Features and Development Guide

This guide covers the AI features currently implemented in AI Project Planner, how to configure their Gemini provider, and how to call the API during development.

Start with the [AI system overview](./ai-system-overview.md) for the complete frontend-to-backend map. For shared data preparation, provider boundaries, and output validation, see the [AI data pipeline](./ai-data-pipeline.md). For implementation architecture, see [AI Agent Data Flow](./ai-agent-data-flow.md) and [AI Behavior and Prompt Architecture](./ai-agent-behavior-and-prompts.md).

## Available Features

### Transform with AI

The project view's **Transform with AI** action accepts a natural-language instruction and asks Gemini to propose changes to the selected project. The proposal can update project details, phases, tasks, dates, priorities, statuses, and task dependencies, as well as add or remove phases and tasks when requested. The project name is immutable.

**Create with AI** creates a blank project and presents the generated plan for review. Select **Apply plan** to save the proposed changes, or **Reject plan** to discard the proposal and open the blank project. Return to **Create project** to start a separate project.

The user reviews a preview of the changes before confirming or rejecting it. Generating a proposal does not modify the project. Proposals expire after 15 minutes; confirmation is rejected if the project changed after the proposal was generated. Completed tasks cannot be moved back to an incomplete status. Existing tasks and phases are preserved unless the instruction explicitly asks to delete, remove, discard, merge, combine, or split items.

The project assistant uses the same proposal-and-review workflow. It accepts instructions and offers quick actions to suggest missing tasks or review risks and add mitigation tasks. It is a project-editing assistant, not a general-purpose chat endpoint: messages result in project proposals rather than free-form answers.

## How Project Transformation Works

The transformation is a two-step operation: **generate a proposal**, then **confirm or reject it**. The first request never writes project changes. Only the explicit confirmation request applies the reviewed proposal.

```mermaid
flowchart TD
    U[User instruction] --> UI[Transform dialog or project assistant]
    UI -->|POST /api/projects/:projectId/ai/transform| API[Hono API]
    API --> AUTH[Validate session and get owner ID]
    AUTH --> LOAD[Load project owned by user]
    LOAD --> CTX[Build project context and transformation prompt]
    CTX --> GEMINI[Gemini structured JSON generation]
    GEMINI --> PARSE[Parse response against project schema]
    PARSE --> CHECK[Validate IDs, dates, phases, tasks, dependencies]
    CHECK --> SAVE[Save proposal, owner, project, and original snapshot]
    SAVE --> PREVIEW[Return proposal and change summary]
    PREVIEW --> REVIEW[User reviews changes in UI]
    REVIEW -->|Reject| DISCARD[Delete stored proposal]
    REVIEW -->|Confirm| RECHECK[Check owner, expiry, and current project snapshot]
    RECHECK --> APPLY[Resolve IDs and apply database batch]
    APPLY --> REFRESH[Reload project in UI]
```

### Request and response data

1. Web sends the project ID in the route, the user's instruction, and (for a recommended quick prompt) its stable `recommendedPromptId`: `organize-phases`, `fill-gaps`, `break-down-tasks`, or `improve-sequence`. Mobile currently has no recommended prompt picker. The Better Auth session cookie authenticates the request. The API derives the owner ID from the session; clients cannot choose an owner ID.
2. The API loads a project the caller owns or can edit. The context includes project details, phase IDs and dates, task IDs and dates, ordering, estimates, phase membership, and dependencies.
3. The server combines context with the instruction and prompt-specific rules for preserving IDs, maintaining valid references, and returning a complete structured project. Recommended prompt IDs are checked against backend operation allowlists; they do not grant permission to mutate data. Gemini uses the server-side `GEMINI_API_KEY` and a JSON response schema.
4. The server parses and validates the response against the original snapshot and operation policy. Existing phases and tasks keep their IDs. New entities use temporary references. `SPLIT_REPLACE` explicitly maps original tasks to replacement refs and migrates dependencies. Validation rejects invalid dates, unknown or removed dependency targets, duplicate or circular dependencies, unauthorized deletions, and attempts to reset completed tasks.
5. The API stores proposal JSON with owner and project IDs, original snapshot, operation policy, policy/prompt versions, and expiry. It returns the proposal ID, original and proposed project, summary, change lists, replacement mappings, and dependency/order changes. Web and Mobile parse this contract and render a review; neither applies the proposed project from client state.
6. On confirmation, the API loads the stored proposal and current project again. It checks owner, project, expiry, and snapshot/revision. It revalidates the stored policy and proposal, requires `acknowledgeDeletions` for destructive changes, resolves temporary refs to permanent IDs, and applies changes in a database batch. If the project changed meanwhile, confirmation fails as stale and the user needs a new proposal.
7. On rejection, the API deletes the stored proposal without changing the project.

Proposal rows become unusable after 15 minutes. Expired rows are also cleaned up when another proposal is saved. The Project Transformation recommended prompts are request metadata with backend-enforced operation scope. Assistant quick actions remain predefined instructions in the separate Assistant conversation flow.

### Initial plan generation and client application

The initial plan flow uses the same Project Transformation endpoint and proposal contract as later edits; there is no separate plan-generation or client-side persistence endpoint.

1. Web and Mobile first create a project record, so the API has an authorized project scope and snapshot.
2. The client builds an instruction from the project description and optional initial-plan details, then calls `POST /api/projects/:projectId/ai/transform`.
3. The API returns a proposal ID, original snapshot, proposed project, summary, change groups, and operation details. The Web client uses its TypeScript response model; Mobile validates the response with its Zod schema. Each client opens its initial-plan review UI.
4. **Apply plan** sends `POST /api/projects/:projectId/ai/transform/confirm` with the proposal ID and destructive acknowledgment state. The server revalidates the stored proposal and commits it; the client then refreshes project data and navigates to the project.
5. **Reject plan** sends the reject endpoint. The generated proposal is discarded; the already-created project remains available as a blank project.

For a project that already exists, the transformation dialog follows the same response and confirm/reject flow. It additionally sends the selected recommended prompt ID when the user chose a quick prompt.

### Data sent to Gemini

For project transformation, the server sends the user's instruction and the project context described above to Gemini. The response must contain the proposed project structure. The session cookie, user ID, database credentials, and Gemini API key are not included in that prompt. Keep sensitive content out of project descriptions and task text if it should not be processed by the configured provider.

The playground is a separate path: an authenticated caller sends `prompt` and optional generation settings; the API validates those fields, calls Gemini text generation, and returns generated text and model name. It does not read or write project data.

### AI Playground API

The authenticated playground endpoint generates plain text from a prompt, with optional system instruction, temperature, and output-token limit. It is intended for development and experimentation; it is not wired to a user-facing playground page and does not create or update projects.

## Configure Gemini

1. Get an API key from [Google AI Studio](https://aistudio.google.com/apikey).
2. Create the local Worker variables file from the example:

   ```powershell
   Copy-Item apps/api/.dev.vars.example apps/api/.dev.vars
   ```

3. Set `GEMINI_API_KEY` in `apps/api/.dev.vars`. Keep this file local; it is ignored by Git.
4. Optionally set `GEMINI_MODEL`. The default is `gemini-3.5-flash-lite`; structured project transformations can fall back to `gemini-3.1-flash-lite` when needed.
5. `AI_DEBUG_ENABLED=true` is set in `apps/api/wrangler.jsonc`. It prints the complete Gemini request body (prompt, schema, and generation settings) for project transformation, full Assistant, and playground requests. Treat these logs as sensitive because they include user-provided prompts and project context.

For production, configure `GEMINI_API_KEY` as a Cloudflare Worker secret:

```bash
npx wrangler secret put GEMINI_API_KEY
```

Set `GEMINI_MODEL` as a Worker variable in the Cloudflare dashboard or Worker configuration. API keys are read by the server and are not returned to clients.

## Run Locally

From the repository root, initialize the local database and start the API and web app:

```bash
pnpm db:migrate:local
pnpm dev:api
pnpm dev:web
```

The API defaults to `http://localhost:8787`; the web app defaults to `http://localhost:3000`. Sign in to the web app to use authenticated AI endpoints.

## Transform a Project Through the API

All project transformation endpoints require an authenticated Better Auth session and are scoped to the signed-in user's project. The app uses these routes:

| Method | Route                                           | Purpose                                 |
| ------ | ----------------------------------------------- | --------------------------------------- |
| `POST` | `/api/projects/:projectId/ai/transform`         | Generate a proposal from an instruction |
| `POST` | `/api/projects/:projectId/ai/transform/confirm` | Apply a proposal                        |
| `POST` | `/api/projects/:projectId/ai/transform/reject`  | Discard a proposal                      |

Generate a proposal with an `instruction` string and optional `recommendedPromptId`. The route limits the complete request body to 32,000 bytes. Before provider inference, the API also rejects a constructed project prompt over 64 KiB and caps the structured response at 16,384 output tokens.

```http
POST http://localhost:8787/api/projects/PROJECT_ID/ai/transform
Content-Type: application/json
Cookie: <signed-in session cookie>

{
  "instruction": "Break down the broad authentication task into smaller actionable tasks.",
  "recommendedPromptId": "break-down-tasks"
}
```

`recommendedPromptId` is optional and is set by the four Project Transformation quick prompts. The successful response uses the standard API envelope and includes `proposalId`, the original and proposed project, a change summary, field changes, ordering and dependency changes, `taskReplacements`, and `expiresAt`. Web and Mobile render that proposal for review. Review the proposal before confirming:

```http
POST http://localhost:8787/api/projects/PROJECT_ID/ai/transform/confirm
Content-Type: application/json
Cookie: <signed-in session cookie>

{
  "proposalId": "PROPOSAL_UUID",
  "acknowledgeDeletions": true
}
```

Set `acknowledgeDeletions` to `true` only after the user acknowledges a proposal that removes or replaces existing entities. Proposals without destructive changes can use the default `false` value.

To reject instead, use `/ai/transform/reject` with the same body. Rejected proposals are discarded without applying changes. A proposal that has expired or whose original project snapshot is stale cannot be confirmed; generate a new proposal in that case.

The AI receives the project's planning context (project details, phases, tasks, and task dependencies) together with the user's instruction. Do not include information in a project that should not be sent to the configured AI provider.

## Call the Playground

The playground is also authenticated and accepts a prompt (up to 10,000 characters), an optional system instruction (up to 4,000 characters), temperature from `0` to `2`, and `maxOutputTokens` from `1` to `8192`.

```http
POST http://localhost:8787/api/ai/playground
Content-Type: application/json
Cookie: <signed-in session cookie>

{
  "prompt": "Explain what a TypeScript interface is.",
  "systemInstruction": "You are an experienced TypeScript teacher.",
  "temperature": 0.7,
  "maxOutputTokens": 1024
}
```

Example response:

```json
{
  "success": true,
  "data": {
    "text": "A TypeScript interface defines...",
    "model": "gemini-3.5-flash-lite"
  }
}
```

## Validation and Provider Behavior

Project transformation output is checked against a structured schema and project rules before it becomes a proposal. Task start and due dates are independently optional. Estimates by themselves leave tasks unscheduled. See the [shared inference limit](../api/api-reference.md#response-format) for generation requests.

The Gemini provider has a request timeout and retries some temporary failures. Project transformation uses structured JSON; the playground generates text.

Transformation errors include a category and may include a suggested next step. For example, if the project changes while a proposal is waiting for confirmation, the API returns `CONCURRENCY_CONFLICT` and suggests creating a new proposal. See the [API response format](../api/api-reference.md#response-format) for the error fields and categories.

Provider configuration, authentication, rate-limit, and timeout errors use the standard API error response.

## Development Checks

Run the API tests with:

```bash
pnpm test:api
```

Relevant implementation lives in `apps/api/src/modules/ai/` and the project UI is in `apps/web/src/components/planner/`. The project transformation routes are registered with the project routes; the playground route is `/api/ai/playground`.

For architecture and behavior details, see [AI Agent Data Flow](./ai-agent-data-flow.md), [AI Behavior and Prompt Architecture](./ai-agent-behavior-and-prompts.md), and [AI Data Pipeline](./ai-data-pipeline.md).

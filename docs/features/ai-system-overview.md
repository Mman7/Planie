# AI System Overview

This is the end-to-end map of Planie's AI features. It follows each user action through the frontend, API, model, proposal review, and database. Use it as the starting point, then follow the linked implementation guides for details.

## The three AI request paths

| User action                                   | Frontend entry                                                                                                      | API path                                                            | Writes project data?                     |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ---------------------------------------- |
| Create an initial plan or transform a project | Web create/review pages, project transformation dialog, inline project assistant; Mobile create and project screens | `POST /api/projects/:projectId/ai/transform` then confirm or reject | Only after confirmation                  |
| Chat with the full Assistant                  | Web `/assistant` page or Mobile Assistant screen                                                                    | `/api/assistant/conversations/...`                                  | Only after confirming an action proposal |
| Try a prompt in the AI playground API         | API consumer/development tool                                                                                       | `POST /api/ai/playground`                                           | No project data access or writes         |

The project transformation dialog's quick prompts (`organize-phases`, `fill-gaps`, `break-down-tasks`, `improve-sequence`) are labels and instructions in the Web client. The backend also receives the selected stable prompt ID and checks the returned operation types against that prompt's allowlist. Mobile currently sends an instruction without a recommended prompt ID.

The Web component called the inline project assistant shares the transformation proposal flow. It does not use the full conversational Assistant API. The full Assistant page and Mobile Assistant have conversation history, read tools, and action proposals.

## Project transformation: request to applied project

```mermaid
sequenceDiagram
    actor User
    participant UI as Web or Mobile UI
    participant API as Hono API
    participant Service as Project AI service
    participant Model as Gemini
    participant DB as D1
    User->>UI: Request a plan or project change
    UI->>API: POST /api/projects/:id/ai/transform
    API->>API: Authenticate, validate request, enforce inference budget
    API->>DB: Load authorized project snapshot
    API->>Service: Build bounded context and prompt
    Service->>Model: Request structured project output
    Model-->>Service: Proposed project and operation intent
    Service->>Service: Resolve targets and validate policy, fields, dates, IDs, dependencies
    Service->>DB: Save proposal with snapshot, policy and expiry
    API-->>UI: Proposal ID, original/proposed data, summary and change details
    UI-->>User: Render review
    User->>UI: Confirm or reject
    UI->>API: POST confirm or reject with proposal ID
    API->>DB: Recheck ownership, expiry and project snapshot
    API->>DB: Apply validated proposal transactionally (confirm only)
    API-->>UI: Result; UI refreshes project data
```

### What the client sends and receives

Generate requests send JSON containing `instruction` and, on Web quick prompts, optional `recommendedPromptId`. The project ID is in the URL. Authentication comes from the signed-in session; the client does not supply the authoritative owner ID.

The response is wrapped in the standard `{ success, data }` API envelope. Its data includes a `proposalId`, original and proposed project context, summary and change descriptions, replacement/dependency/order details where applicable, and an expiry. Web parses it through its API response types; Mobile validates it with Zod before showing the review dialog.

The review screen displays proposed changes. On confirm, the client sends the `proposalId` and `acknowledgeDeletions` flag. It does not send the proposed project back for saving. The server loads its stored proposal, checks that the project still matches the original snapshot/revision, revalidates the proposal, resolves temporary refs to permanent IDs, and applies it. The UI then refreshes data from the normal project API. Reject discards the proposal and leaves the project data untouched.

For initial plan generation, both clients create the project first, then use this same transformation route. Rejecting leaves that newly-created project blank. Replacement-based task splitting is a destructive proposal: the original task stays until confirmation, and the server requires destructive acknowledgment before applying its replacement tasks and dependency mappings.

## Full Assistant: conversation and action proposals

```mermaid
flowchart TD
    UI[Web Assistant or Mobile Assistant] -->|Create/list conversation| C[/api/assistant/conversations]
    UI -->|Send message with requestId| M[/api/assistant/conversations/:id/messages]
    M --> AUTH[Authenticate, validate, enforce inference budget]
    AUTH --> CTX[Load conversation and authorized project context]
    CTX --> PROMPT[Bounded history, metrics, relevant tasks and tool descriptions]
    PROMPT --> MODEL[Gemini structured text/tool response]
    MODEL --> READ{Read tool or proposal tool?}
    READ -->|Read| TOOLS[Run read-only project tool]
    TOOLS --> MODEL
    READ -->|Proposal| PREVIEW[Build and store action proposal message]
    READ -->|Text| ANSWER[Store assistant text message]
    PREVIEW --> UI
    ANSWER --> UI
    UI -->|Confirm/reject proposal decision| DECISION[/api/assistant/conversations/:id/proposals/:proposalId/decision]
    DECISION --> VALIDATE[Check owner, expiry, project revision and deletion acknowledgment]
    VALIDATE --> APPLY[Apply confirmed project delta in database batch]
```

Web sends an `Accept: text/event-stream` header and consumes `progress`, `complete`, and `failure` events. Mobile makes a normal JSON request and receives the final message. Both use the same conversation and proposal routes. A new conversation can be created before the first message; messages and action proposals are stored as conversation records. Assistant proposals expire after 15 minutes and become stale if their project revision changed. Read tools do not mutate project data.

**Contract issue found during this review:** the API requires `requestId` to be a UUID (`apps/api/src/modules/assistant/assistant.validation.ts`), while Mobile currently sends a `req-...` value from `AssistantScreen.tsx`. That means Mobile Assistant message requests may be rejected by validation until the client generates a UUID. The Web request path should be checked separately if diagnosing a message rejection.

The Assistant proposal decision route takes `decision` and `acknowledgeDeletion`. Confirm rebuilds and validates the delta from stored proposal input; reject records a rejection. In both cases the client refreshes messages, and after confirmation it refreshes project data.

## Playground

The playground endpoint accepts a prompt and optional system instruction and generation settings. The API authenticates the user, validates the request and inference budget, calls Gemini text generation, and returns generated text and model name. It does not load project context, store an action proposal, or write project records.

## Shared backend boundaries

1. **Client:** gathers user intent, sends an authenticated request, parses response data, renders a preview, and asks the user to confirm or reject.
2. **API/controller:** authenticates the session, validates request schemas, applies inference limits, and selects the relevant service.
3. **AI service:** loads allowed project context, builds the prompt, calls the provider, parses structured output, resolves targets, and validates operations against backend rules.
4. **Proposal storage:** keeps the proposal and source revision/snapshot so it can be checked later. Generation does not apply project changes.
5. **Confirmation service/repository:** checks ownership, expiry, staleness and destructive acknowledgment, then performs the database update. The model cannot authorize or execute this step.

The API uses the server-side `GEMINI_API_KEY`; it is not sent to clients or included as project prompt data. Project descriptions, phase/task data and user instructions are sent to the configured provider as context. Do not put secrets in those fields.

`AI_DEBUG_ENABLED=true` is set in `apps/api/wrangler.jsonc`. The backend terminal prints the complete Gemini request body, including prompts and project context but not the API key.

## Source map

### Web and Mobile clients

- Web initial plan: `apps/web/src/app/create/page.tsx`, `apps/web/src/components/planner/create/InitialPlanReview.tsx`
- Web transformation and quick prompts: `apps/web/src/components/planner/project/project-transformation-dialog.tsx`
- Web inline project assistant (transformation flow): `apps/web/src/components/planner/assistant/assistant-panel.tsx`
- Web request/response wrapper: `apps/web/src/lib/api.ts`
- Web full Assistant UI and streaming: `apps/web/src/app/assistant/page.tsx`, `apps/web/src/components/planner/assistant/assistant-api.ts`, `assistant-stream.ts`, `apps/web/src/hooks/assistant/useSendTurn.ts`
- Mobile initial plan and project actions: `apps/mobile/src/features/projects/components/create/CreateProjectScreen.tsx`, `apps/mobile/src/features/projects/components/project/ProjectScreen.tsx`
- Mobile transformation contract and requests: `apps/mobile/src/features/projects/services/projects.ts`, `TransformationReviewDialog.tsx`
- Mobile full Assistant: `apps/mobile/src/features/assistant/components/AssistantScreen.tsx`, `apps/mobile/src/features/assistant/services/assistant.ts`

### API and AI services

- Project AI routes/controllers: `apps/api/src/modules/projects/project.routes.ts`, `apps/api/src/modules/ai/controllers/project-ai.controller.ts`
- Project AI orchestration, prompt, schema, validation and target resolution: `apps/api/src/modules/ai/services/project-ai.service.ts`, `project-ai.behavior.ts`, `project-ai.validation.ts`, `target-resolution.service.ts`, `project-context.service.ts`, `apps/api/src/modules/ai/prompts/project-transformation.prompt.ts`, `apps/api/src/modules/ai/schemas/project-ai.schema.ts`
- Project proposal persistence and apply: `apps/api/src/modules/ai/services/project-ai.proposal.ts`, `apps/api/src/modules/ai/repositories/project-ai.repository.ts`
- Full Assistant routes/controllers/orchestration: `apps/api/src/modules/assistant/assistant.routes.ts`, `assistant.controller.ts`, `assistant.service.ts`, `assistant.turn.ts`, `assistant.tools.ts`, `assistant.context.ts`, `assistant.proposals.service.ts`, `assistant.repository.ts`
- Playground: `apps/api/src/modules/ai/controllers/ai-playground.controller.ts`, `apps/api/src/modules/ai/services/ai-playground.service.ts`
- Provider implementation: `apps/api/src/modules/ai/providers/gemini/gemini.provider.ts`

## Follow the details

- [AI features and development](./ai-development.md): request examples, configuration, limits and project transformation lifecycle.
- [AI data pipeline](./ai-data-pipeline.md): context construction, provider boundary and validation stages.
- [AI agent data flow](./ai-agent-data-flow.md): proposal lifecycle, persistence, confirmation and errors.
- [AI behavior and prompts](./ai-agent-behavior-and-prompts.md): prompt rules, target resolution and operation policy.
- [Assistant](./assistant.md): conversations, streaming and Assistant tools/proposals.
- [API reference](../api/api-reference.md): shared authentication and HTTP response conventions.

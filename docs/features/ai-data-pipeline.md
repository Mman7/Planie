# AI Data Pipeline

This document describes how Planie prepares application data for AI features. It covers the shared path from an authenticated request to bounded model context, structured output validation, and a reviewable project proposal.

For the complete frontend entry points and feature-by-feature request paths, start with the [AI system overview](./ai-system-overview.md).

The pipeline is used by project transformation and Planie Assistant. It is described from a data perspective in [AI Agent Data Flow](./ai-agent-data-flow.md) and from a behavior/prompt perspective in [AI Behavior and Prompt Architecture](./ai-agent-behavior-and-prompts.md). The AI Playground is different: it accepts caller-provided prompt settings and does not load or write project data.

## Pipeline overview

```mermaid
flowchart TD
    REQUEST[Authenticated request] --> ACCESS[Authenticate and check project access]
    ACCESS --> LOAD[Load the selected project scope]
    LOAD --> PREPARE[Build bounded AI context]
    PREPARE --> PROMPT[Combine instruction, context, and rules]
    PROMPT --> MODEL[Gemini generation]
    MODEL --> PARSE[Parse model output]
    PARSE --> VALIDATE[Validate schema and project rules]
    VALIDATE --> PROPOSAL[Store reviewable proposal]
    PROPOSAL --> DECISION[User confirms or rejects]
    DECISION --> APPLY[Revalidate and apply confirmed changes]
```

The generation step does not modify the project snapshot. For a new AI plan, the client creates an empty project first; transformation generation then stores only a proposal. Mutations to that project happen only after the user reviews the proposal and explicitly confirms it.

## 1. Establish the request scope

The API authenticates the request with the Better Auth session and derives the user identity on the server. Clients do not choose an owner ID. The project ID comes from the route or conversation context, and the API checks that the signed-in user can access the project.

The Assistant preserves the project scope on conversation messages. A conversation without a project cannot use project-specific context.

## 2. Load only relevant data

The server loads data within the authorized project scope rather than sending the whole database to the provider. Depending on the feature, the context can include:

- Project name, description, dates, status, and other project details
- Phase IDs, names, dates, ordering, and status information
- Task IDs, names, descriptions, dates, estimates, status, ordering, and phase membership
- Task dependencies
- Deterministic progress, blocked-task, deadline, schedule-conflict, and risk information
- Bounded recent conversation history and recent read-tool results for the Assistant

The project transformation flow sends the complete accepted project snapshot needed to produce a replacement proposal. The Assistant uses a compact overview, ranked relevant tasks, bounded tool results, and limited conversation history. Task results are paginated and capped.

## 3. Prepare the model context

The server combines the user's instruction with the selected project context and feature rules. These rules tell the model to preserve existing IDs, keep the project name unchanged where required, maintain valid references, and return the expected complete or action-specific structure.

Preparation also includes deterministic work that should not be delegated to the model. The backend calculates progress and other project metrics, applies task and dependency scope, and validates tool arguments against the loaded project snapshot. Project records are treated as untrusted data in the system prompt.

For long Assistant conversations, the system keeps a bounded recent history. When enough older messages exist, it creates or updates a stored conversation summary. If summarization fails, the Assistant continues with the existing summary and recent messages; full messages remain available through history pagination.

## 4. Data protection boundaries

The following are not included in the model prompt:

- Session cookies
- User IDs used for authorization
- Database credentials
- The Gemini API key
- Data from projects outside the authorized scope

Project descriptions, task text, and conversation content can be sent to the configured AI provider as part of the relevant context. Do not place secrets or information that must not leave the application in those fields.

The provider key is read server-side. It is never returned to the browser or stored in conversation messages or proposal data.

## 5. Validate model output

The model response is parsed before it can become a proposal. Validation checks the expected schema and project rules, including:

- Valid project, phase, task, and dependency references
- Preserved IDs for existing entities
- Temporary references for newly generated entities where needed
- Valid date ranges and independently optional task dates
- No duplicate, circular, cross-project, or removed dependency targets
- No attempt to move a completed task back to an incomplete status
- Valid Assistant operation arguments and authorized project scope

The Scheduling Engine handles dependency ordering and requested due-date calculations. Calculated dates are still part of the proposal and require confirmation.

Invalid output is rejected and is not persisted as an actionable proposal.

## 6. Review and apply

A valid result is stored with the relevant owner, project or conversation scope, original project snapshot, and expiry time. The UI displays the proposed changes before any database mutation.

On confirmation, the server checks authorization, expiry, current project revision or snapshot, and the proposal data again. New entities receive permanent IDs and confirmed changes are applied in a database batch. A stale or expired proposal is rejected and must be generated again.

Rejecting a proposal removes it without changing the project.

Web and Mobile both parse the proposal response and render a review view. The response includes original project context, the complete proposed project, summary, change groups, field diffs, ordering and dependency changes, and task replacement mappings. On Apply, a client sends only the project ID, proposal ID, and deletion acknowledgment to the confirmation endpoint; it does not send back or persist the proposed project object. The server reloads the saved proposal, revalidates it, commits the changes, and then the client refreshes its project query/state.

For initial AI plan creation, both clients create a blank project first, call the same transformation endpoint with a generated instruction, and show the same proposal contract in an initial-plan review. Confirm commits the plan. Reject discards the proposal and leaves the blank project available.

## Feature differences

| Feature                | Input context                                                                                    | Output                                      | Writes project data?    |
| ---------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------- | ----------------------- |
| Project transformation | Full accepted project snapshot plus instruction                                                  | Structured replacement proposal             | Only after confirmation |
| Planie Assistant       | Compact project overview, deterministic metrics, ranked tasks, bounded tools, and recent history | Text response or structured action proposal | Only after confirmation |
| AI Playground          | Caller-provided prompt and optional generation settings                                          | Generated text                              | No                      |

## Source code

The main implementation areas are:

- `apps/api/src/modules/ai/` for project transformation and provider calls
- `apps/api/src/modules/assistant/assistant.context.ts` for bounded Assistant context
- `apps/api/src/modules/assistant/assistant.tools.ts` for validated read tools
- `apps/api/src/modules/assistant/assistant.schedule.ts` for scheduling integration
- `packages/scheduling-engine/` for dependency and working-time calculations

Feature-specific API details remain in [AI Features and Development Guide](./ai-development.md) and [Planie Assistant](./assistant.md).

# AI Data Pipeline

For the full feature-by-feature frontend and backend request map, start with the [AI system overview](./ai-system-overview.md).

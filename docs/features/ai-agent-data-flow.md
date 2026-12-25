# Planie AI Agent Data Flow

This document describes how Planie moves data through the AI Project Management Agent. It covers both Project Transformation and Planie Assistant.

For a feature-by-feature map from Web and Mobile actions through API routes and back to client application, see the [AI system overview](./ai-system-overview.md).

The AI model proposes changes. The backend authenticates requests, authorizes project access, loads authoritative D1 data, validates model output, stores proposals, and applies only explicitly confirmed changes.

## Mermaid setup

```mermaid
%%{init: {"theme":"base","themeVariables":{"primaryColor":"#305b96","primaryBorderColor":"#305b96","primaryTextColor":"#ffffff","secondaryTextColor":"#ffffff","tertiaryTextColor":"#ffffff","lineColor":"#64748b","fontFamily":"Trebuchet MS, Arial, sans-serif"}}}%%
flowchart TD
    USER[Authenticated user] --> AUTH[Session and project authorization]
    AUTH --> SNAPSHOT[Load authoritative project snapshot]
    SNAPSHOT --> CONTEXT[Build bounded AI context]
    CONTEXT --> PROMPT[Combine instruction, rules, history and tools]
    PROMPT --> GEMINI[Gemini structured or text generation]
    GEMINI --> VALIDATE[Zod and deterministic validation]
    VALIDATE --> STORE[Persist reviewable proposal]
    STORE --> PREVIEW[Preview returned to Web or Mobile]
    PREVIEW --> DECISION{User decision}
    DECISION -->|Reject| DISCARD[Remove proposal]
    DECISION -->|Confirm| REVALIDATE[Revalidate ownership, expiry and snapshot]
    REVALIDATE --> APPLY[Transactional D1 persistence]
    APPLY --> RESULT[Updated project response]
```

## Current architecture layers

Planie's AI architecture has 10 logical responsibility layers. They are modules and responsibilities, not 10 separate AI agents:

| Layer                                   | Responsibility                                                  | Current implementation                                                       |
| --------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 1. Agent Orchestrator                   | Coordinates request, context, intent, proposal and confirmation | Project AI service and Assistant service/turn loop                           |
| 2. Semantic Intent Understanding        | Normalizes natural-language operations                          | Project AI behavior fallback and Gemini intent object                        |
| 3. Target Resolution                    | Resolves IDs, names, implicit targets and ambiguity             | Independent target-resolution service; still expanding contextual references |
| 4. Operation Planning                   | Builds typed operations and dependencies                        | Project AI intent object and Assistant action operations                     |
| 5. AI Behavior System                   | Applies global and operation-specific rules                     | Project AI behavior, transformation prompt and Assistant system prompt       |
| 6. Operation Policy and Permissions     | Generates and persists backend authorization                    | Project AI operation policy; Assistant proposal validation                   |
| 7. Deterministic Validation             | Checks final project integrity independently of the model       | Project AI validator, planning validation and Scheduling Engine              |
| 8. Project Context System               | Builds authorized current project and history context           | Project snapshot/context services and Assistant context/history modules      |
| 9. Scheduling Engine Integration        | Calculates dependencies and working-time dates                  | `@repo/scheduling-engine` and Assistant schedule integration                 |
| 10. Proposal Preview and Human Approval | Presents meaningful changes and requires confirmation           | Project and Assistant proposal lifecycle                                     |

## Project Transformation data flow

### 1. Generate request

The Web client sends (the recommended prompt ID is optional and is included only when a Web quick prompt is selected):

```http
POST /api/projects/:projectId/ai/transform
Cookie: Better Auth session

{
  "instruction": "Split the authentication task into smaller tasks",
  "recommendedPromptId": "break-down-tasks"
}
```

The controller:

1. Requires an authenticated user.
2. Parses `instruction` and optional `recommendedPromptId` with Zod. The prompt ID is checked against a backend allowlist and constrains the operation types allowed in the proposal. Mobile currently has no recommended prompt picker and sends the instruction without that field.
3. Checks the inference budget.
4. Derives the project ID from the route.
5. Derives the user ID from the session.

The client never supplies or chooses an owner ID.

### 2. Authoritative snapshot

The service loads `ProjectSnapshot` only for an owned or editable project. The context includes:

- Project name, description, status, priority and dates
- Phase IDs, names, dates, ordering and hold state
- Task IDs, phase assignment, text, status, priority, estimates and dates
- Task dependencies
- Milestone information

The AI does not receive data outside the authorized project scope.

### 3. Prompt and provider request

The server builds a transformation prompt containing:

- The bounded project context
- The original instruction
- ID-preservation rules
- Split/merge and relationship rules
- A request for structured JSON
- An informational `intent` operation plan

Gemini receives project text and conversation instructions, but not the session cookie, database credentials or Gemini API key. Sensitive project content should still be treated as provider-submitted data.

### 4. Structured response

Gemini must return JSON matching `transformedProjectGeminiSchema`. It contains:

- `summary`
- `intent.operations`
- `project.name`, `description`, `status`, `priority`, dates and appearance
- `project.phases`
- `project.tasks`
- `project.newMilestones`

Existing entities use IDs. New entities use temporary `ref` values. The response is parsed again with Zod and then validated against the original project snapshot.

### 5. Proposal persistence

After validation, the service persists:

- Proposal ID
- Owner and project IDs
- Original project snapshot
- Project revision
- Proposed project JSON
- Operation intent
- Operation policy
- Policy and prompt versions
- Expiry time

A proposal currently expires after 15 minutes.

### 6. Preview response

The generate response uses the standard success envelope and includes the original project, proposed project, summary, change groups, `taskReplacements`, `orderingChanges`, `dependencyChanges`, and expiry metadata. Web's API client and Mobile's Zod response schema parse these fields for their review dialogs. The clients show the candidate effects and send the proposal ID on confirmation; they do not persist the proposed project themselves.

No database mutation occurs during generation.

### 7. Confirm or reject

Confirm (the client sets `acknowledgeDeletions: true` after the user acknowledges destructive changes):

```http
POST /api/projects/:projectId/ai/transform/confirm

{
  "proposalId": "proposal-id",
  "acknowledgeDeletions": true
}
```

Reject:

```http
POST /api/projects/:projectId/ai/transform/reject

{
  "proposalId": "proposal-id",
  "acknowledgeDeletions": false
}
```

On confirmation, the backend:

1. Loads the stored proposal.
2. Checks owner, project and expiry.
3. Loads the current snapshot.
4. Rejects stale or changed projects.
5. Revalidates the stored policy and proposal.
6. Requires destructive acknowledgment when deletion is permitted.
7. Generates permanent IDs for temporary refs.
8. Resolves proposal-local refs to permanent IDs and applies changes transactionally, including validated dependency rewrites for task replacements.

On rejection, the proposal is removed without changing project data.

## Assistant data flow

The Assistant uses a separate conversation lifecycle:

```text
POST /api/assistant/conversations/:id/messages
  -> Claim turn and save user message
  -> Load authorized project snapshot
  -> Build bounded overview, metrics, ranked tasks and history
  -> Generate text/tool call JSON
  -> Execute read tools or prepare an action proposal
  -> Stream progress and final response
```

Assistant read tools cannot mutate project data. The proposal tool creates an in-memory project delta and preview. It never applies that delta directly.

Each proposal stores:

- Project ID
- Project revision
- 15-minute expiry
- Requested operations
- Working-time settings
- Structured change preview

Confirmation reuses the conversation owner and project scope, checks the revision and expiry again, rebuilds the delta, requires deletion acknowledgment, and applies the result in a database batch.

## What Gemini does not control

Gemini does not:

- Choose project authorization
- Select database owner IDs
- Persist proposals or project changes
- Bypass operation policy
- Resolve authoritative IDs without backend validation
- Calculate final authoritative task dates without the Scheduling Engine
- Override D1 constraints
- Confirm destructive changes

The backend compares original and proposed snapshots and validates field changes, entity deletion, relationships, dependency cycles, completed task protection and project scope.

## Error classes

Current and target structured error families include:

- `AMBIGUOUS_TARGET`
- `TARGET_NOT_FOUND`
- `CLARIFICATION_REQUIRED`
- `UNAUTHORIZED_FIELD_CHANGE`
- `UNAUTHORIZED_ENTITY_DELETION`
- `UNAUTHORIZED_RELATIONSHIP_CHANGE`
- `UNEXPECTED_MISSING_ENTITY`
- `ENTITY_PRESERVATION_FAILED`
- `OPERATION_SCOPE_VIOLATION`
- `INVALID_OPERATION_PLAN`
- `STALE_PROPOSAL`
- `PROPOSAL_EXPIRED`
- `DESTRUCTIVE_CONFIRMATION_REQUIRED`
- `CIRCULAR_DEPENDENCY`

## Related documents

- [AI Features and Development Guide](./ai-development.md)
- [AI Data Pipeline](./ai-data-pipeline.md)
- [Planie Assistant](./assistant.md)
- [AI Behavior and Prompt Architecture](./ai-agent-behavior-and-prompts.md)

# AI Agent Data Flow

For the complete frontend entry points and all AI request paths, see the [AI system overview](./ai-system-overview.md).

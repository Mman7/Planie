# AI cost and security audit

## Endpoints and baseline limits

| Operation | Provider path | Deterministic controls and gaps |
| --- | --- | --- |
| Assistant message, JSON or SSE | `POST /api/assistant/conversations/:id/messages` | Shared authenticated budget. Input max 6,000 characters. A turn has a shared 20-minute deadline and runs at most three read-tool executions and four reply generations, plus at most one history summary. Reply calls have a 4,096-token output cap. Summaries have a 10-second timeout and a 1,300-token output cap. |
| Initial plan and project transformation | `POST /api/projects/:projectId/ai/transform` | Same entry point and budget. Bounded request body and instruction. The actual prompt carries a complete replacement snapshot. At baseline it lacked an application prompt budget and an explicit output cap and could wait up to ten minutes. |
| Playground and settings connectivity check | `POST /api/ai/playground` | Shared budget. Prompt max 10,000 characters and system instruction max 4,000. Caller output cap is at most 8,192 when supplied. At baseline the omitted cap used the provider default. |
| Confirmation and rejection | Assistant decision and project transform confirm/reject endpoints | Validate and atomically apply or discard saved proposals. No inference. Assistant has durable decision receipts. Legacy transform serializes confirmation and cannot apply a proposal twice. |
| Inbox, history and chat administration | Inbox reads/refresh and conversation/history endpoints | No inference. Conversation history pagination and project-scoped summaries bound what is sent in subsequent turns. |

Migration 0016 extends the shared D1 counter to admit up to 20 requests per account per fixed minute and 120 per UTC day. Rejections return `429` with `Retry-After`. The two windows update atomically across concurrent Workers and inference routes. One admitted request can bill several provider calls. Adjacent fixed windows permit bursts and open registration can multiply accounts. Provider quota, project-wide spend alarms, and per-operation limits remain release concerns.

## Tool execution, retries and usage

- Assistant populates a compact project context and uses recent messages, a rolling summary and a limited set of recent tool results. Read tools use declared schemas and the validated project snapshot. They do not expose arbitrary SQL. Mutating proposals go through explicit confirmation and the planning data model.
- A unique conversation/request/role index and a durable turn lease deduplicate Assistant message writes. The lease fences late results. Recovery can still initiate a second paid call after a worker or network failure. Repeated transformation generation has no idempotency key. Concurrent confirmations remain guarded independently.
- Text retries and structured model fallback are bounded in attempt count. Baseline playground timeout was ten minutes per HTTP attempt. Structured provider fallback shared its configured deadline but could retry upstream quota or service errors on additional models.
- Assistant persists available provider token usage in message metadata. The Gemini adapters now emit a structured event for each attempt with account ID, provider/model, operation, timestamp, duration, status, safe error category and provider-reported tokens when available. Prompts, raw errors and credentials are excluded. Export, retention, aggregation and alerting depend on the deployed Worker logging configuration. There is no D1 usage ledger.

## Priorities

- **AI-01 (P1)**. Transformation rejects prompts over 64 KiB before inference and explicitly requests up to 16,384 output tokens. It has a 20-minute provider deadline. Playground defaults to 2,048 output tokens and shares one 20-minute network deadline across retries and model fallback. Its key goes in the `x-goog-api-key` header. Tests cover the oversized input boundary, header, default cap, and shared retry signal. A full replacement receives the complete accepted snapshot.
- **AI-02 (P1)**. Add a daily/operation allowance and a provider-attempt or token budget for rollout. Meter work at inference dispatch so retries, fallback, summaries and tools are included. Pair application limits with provider-project budget alerts and onboarding controls. Calibrate thresholds against observed staging usage.
- **AI-03 (P2)**. Per-attempt telemetry has been implemented. Transformation generation still needs scoped idempotency keys, immutable input association, short lease expiry and stored outcomes. Assistant duplicate confirmation guarantees remain covered.
- **Baseline verification**. The 113-test local API run covered atomic shared budgeting, status and header behavior for budget rejection, Assistant lease recovery, tool-loop limits, invalid provider output, and stale/concurrent proposal confirmation. Live provider budget and deployment configuration were outside scope.

[Gemini API generation and usage metadata](https://ai.google.dev/api/generate-content) · [Gemini model capabilities](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite)

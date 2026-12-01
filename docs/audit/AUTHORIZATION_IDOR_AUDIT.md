# Authentication and IDOR audit

## Ownership and endpoint inventory

| Route family | Session and object boundary |
| --- | --- |
| `/api/projects` and `/:projectId` | Session identity comes from Better Auth. List and read filter to current project access. Owner-only update/delete applies to project settings and lifecycle. |
| `/api/projects/:projectId/plan`, phases, tasks and dependencies | Access is checked at the project and nested objects are scoped to their parent. Writes require an active writable project. Dependency endpoints validate both tasks and the dependency graph. |
| Nested comments, labels, time entries and milestones | Child objects use the project/task hierarchy. Comment updates and deletion require the author. Labels must match the task's project. Project write privileges apply to editing the plan. |
| Project members, invitations, and `/api/invitations` | Owner governs sharing and transfer. Accepting an invitation intentionally grants access to an eligible signed-in holder of a valid one-time link. |
| `/api/templates` and `/api/account` | Built-ins are shared seeds. Saved templates and account deletion are scoped to the authenticated account. |
| `/api/inbox` | List and read state are scoped to recipient plus current project access. Activity is scoped to current project access. |
| `/api/assistant/conversations` | Conversations, messages, history cursors and decision IDs are scoped to the conversation owner. As implemented, a conversation can bind an accessible shared project. Viewer access permits read context. Writing requires edit access at proposal application. |
| Project transformations and playground | Session and account budget precede provider calls. Transform checks project access and edit role, and confirmation rechecks actor, project, expiry and revision. Playground only receives caller-provided text. |
| `/api/auth/*`, `/api/auth/me`, and `/api/health` | Better Auth handles authentication routes; the API exposes current-account state and a public D1 health probe. |

## AI authorization and HTTP security

- Model tool arguments are validated and evaluated within the loaded project snapshot. Knowing a task ID from another project does not add it to that snapshot. Proposal decisions bind the session owner, conversation and proposal ID, then check scoped project access, current revision and expiry before a guarded D1 batch. Legacy transformations bind the proposal to actor plus project and guard the final commit.
- The app enforces exact configured CORS, checks write origins, uses bounded request bodies and Zod validation, and returns sanitized API errors. SQL paths use parameterized Drizzle operations. The web paths examined render text through React and assistant Markdown through a bounded renderer. Final cookie behavior and headers require verification on the deployed HTTPS hosts.
- **AUTH-01 (P1)**. Project history remains in D1 with current access enforced for scoped names, history, search, proposal reads and duplicate reply delivery. Unknown legacy provenance is filtered. Explicitly unlinked turns remain available, and only the current validated scope can contribute to a new model prompt.
- **AUTH-02 (P2)**. The real-session HTTP fixture exercises cross-account project read/update/delete, task read/update/delete, mixed task and project paths, foreign phase assignment and dependency creation, conversation read/send, project binding changes and proposal ID substitution. Unauthorized resources yielded 404, and invalid relation targets within an authorized project returned 409. The fixture confirmed the foreign task retained its original title and no cross-project dependency was written. A separate D1-backed Assistant test exercises a valid tool call with a foreign task ID, and proposal tests cover expiry and repeated decisions.
- **AUTH-03 (P2)**. Confirm deployed cookie origin/Secure/SameSite behavior, distributed login/sign-up abuse controls, sanitized debug configuration, and frontend response headers. Baseline confirms session revocation on sign-out and the browser-origin checks through local real-session integration.

No direct P0 cross-account access was established by the reviewed code and baseline tests. This conclusion is limited to examined paths and exercised fixtures.

[API route registration](../../apps/api/src/app.ts) · [Project access predicates](../../apps/api/src/modules/projects/project-access.repository.ts) · [Assistant proposals](../../apps/api/src/modules/assistant/assistant.proposals.service.ts)

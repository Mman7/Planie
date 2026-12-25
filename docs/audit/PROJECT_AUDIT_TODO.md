# Planie Project Audit & Improvement TODO

> Historical audit snapshot dated 2026-12-01. Items marked `[x]` were
> completed during that audit. The issue tables and verification results below
> record the audit baseline and are not a statement of current open defects.
> The only follow-ups left open at the time were AUDIT-014 and AUDIT-015.

## Audit Information

- Audit date: 2026-12-01
- Baseline: `main` at `0abc665`, including the existing working-tree changes to planner hooks and views, Assistant history and its `0014` migration, Playwright tests, and feature documentation. Existing changes remain in the working tree.
- Scope: application routes, API modules, D1 schema and migrations, shared domains, scheduling, AI, tests, documentation, and local runtime. Production review is limited to configuration and release requirements.
- Overall status: 14 items verified and closed. Two P2 follow-ups remain for production-like data and scale measurements. The audit includes local application, database, and toolchain verification.

## 1. Executive Summary

The audit closed its initial priorities: request handling and AI usage controls,
dependency integrity at write time, AI transformation state transitions, and
recovery from failed requests. Planner hydration uses one authorized plan
request per project, and AI initial plans require review before applying, even
when no milestones are proposed. See the checked items and final verification
for the audit's evidence; these statements describe the audit result, not a
fresh verification of the repository.

The first production build found a missing Suspense boundary on the invitation route. The initial dependency scan reported a critical Windows toolchain advisory and a moderate development-tool advisory. No confirmed application-level P0 item was identified in the audited paths.

## 2. Feature Completeness

| Feature                                | Current flow and question to verify                                                                                                                                                                            | Priority and source                                                                     |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Sign-in, profile, account              | Better Auth sign-in, local preference storage, and guarded account deletion. A network failure can leave the login form busy.                                                                                  | P2, `apps/web/src/app/login`, `apps/api/src/modules/auth`                               |
| Projects, search, and Dashboard        | Project navigation and local filtering use a common hydrated project list. Failed dependency fetches currently look like an empty graph.                                                                       | P2, `apps/web/src/hooks/planner`, `apps/web/src/app/projects`                           |
| Phases, tasks, and dependencies        | Standard writes have project access guards. Dependency validation reads before writing; phase reorder accepts a partial list. Verify null assignment on phase deletion and consistent task status transitions. | P1/P2, `apps/api/src/modules/planning`                                                  |
| List, Kanban, and Gantt                | All share the planner task model. Check linked views, updates, errors, and mobile UI. Calendar preferences apply to Timeline, date fields, and reminders.                                                      | P2, `apps/web/src/components/planner/project`                                           |
| Milestones, comments, labels, and time | HTTP routes and planner UI exist. Check task/project scoping, read-only states, and history preservation.                                                                                                      | P2, `apps/api/src/modules/planning`                                                     |
| Collaboration and templates            | Owner-managed access and single-use invites, plus built-in and personal templates. Verify role transitions and copied data.                                                                                    | P1 verification, `apps/api/src/modules/collaboration`, `apps/api/src/modules/templates` |
| Inbox and settings                     | D1 Inbox and device preferences exist. Check ownership, catch-up, repeat checks, and session separation.                                                                                                       | P2 verification, `apps/api/src/modules/inbox`, `apps/web/src/lib/settings`              |
| Assistant and conversations            | D1-backed history, search, cursor pagination, streamed progress, and separately confirmed proposals. Verify ownership, context scoping, retry, and secret handling.                                            | P1 verification, `apps/api/src/modules/assistant`                                       |
| Project Transformation and playground  | Gemini generation and a separate confirmation flow exist. Checklist includes retained IDs, snapshots, dependency scope, and completion timestamps.                                                             | P1, `apps/api/src/modules/ai`                                                           |

## 3. Security Issues

| ID        | Severity | Evidence and affected area                                                                                                                                       | Risk and fix                                                                                                                                           |
| --------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| AUDIT-001 | Medium   | `apps/api/src/app.ts` allows any localhost browser origin and lacks a common origin check for mutations. Request-size limits cover only three project AI routes. | Align browser origin checks with configuration and bound request bodies before parsing. Preserve session checks and authenticated non-browser clients. |
| AUDIT-002 | Medium   | `apps/api/src/middleware/error.middleware.ts` logs entire unexpected errors. Most controllers parse JSON directly.                                               | Return a consistent error for malformed requests and log only safe diagnostic fields.                                                                  |
| AUDIT-003 | Medium   | Chat, transformation generation, and playground lack a shared per-account inference budget.                                                                      | Limit authenticated inference before provider calls and expose a retryable response.                                                                   |

| AUDIT-011 | Critical and Moderate upstream severities | The lockfile resolved affected `cross-spawn` and `esbuild` versions through developer and build tooling. | Update the transitive resolutions and verify the install, advisory scans, build, and Drizzle. [cross-spawn advisory](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) · [esbuild advisory](https://github.com/advisories/GHSA-67mh-4wv8-2f99) |

## 4. Architecture Issues

- The project transformation validator uses a separate graph implementation from the Scheduling Engine and considers removed task IDs valid dependency targets. Inspect replacements and align validated input with the persisted graph (AUDIT-006).
- Planner hydration duplicates HTTP round trips for each project's related records and silently substitutes empty dependencies on failure (AUDIT-009).

## 5. Code Quality Issues

- Inventory over 800 non-empty lines includes the reusable Kanban component and Assistant integration test file. Keep splits tied to a concrete maintenance problem. The current audit makes targeted edits rather than length-only refactors.
- Shared error handling and status transitions are candidates for reuse across entry points (AUDIT-002, AUDIT-005).

## 6. Performance Issues

- Planner startup makes one request per list page plus three related-record requests per project. Measure request count using browser interception and check results with a multi-project fixture (AUDIT-009).
- The Scheduling Engine can loop indefinitely for a positive estimate with no working weekdays. Validate inputs and use bounded calendar arithmetic for large estimates (AUDIT-007).

- Combined plan reads still load every authorized project for workspace-wide metrics. Whole-project AI transformation also serializes the plan for replacement. Verify both under a representative large workspace before a new API or a partial-plan design is chosen (AUDIT-014).

## 7. Database Issues

- Dependencies have a unique pair index, but graph checks run before the guarded write. Two otherwise valid concurrent changes can introduce a cycle. Enforce graph integrity at the D1 write boundary and check upgrades without mutating legacy rows (AUDIT-004).
- Full-project AI replacement updates `status` on existing tasks but omits `completed_at` from its update. Standard writes also refresh the timestamp when saving an already completed status (AUDIT-005).

## 8. Documentation Gaps

- Align API behavior, local configuration, and release verification guidance with the new request handling, quotas, and migrations (AUDIT-010).
- Cross-link the detailed feature guides from the API reference. Keep Calendar's scope explicit (AUDIT-010).

## 9. Missing Features

- Essential: runtime verification of implemented workflows and data invariants in the checklist below.
- Important: reliable login and planner load failure handling.
- Optional product decision: a standalone calendar view. Current acceptance covers Gantt, the date picker, and calendar preferences.

## 10. Improvement TODO

- [x] AUDIT-001 — P1, API security. Align origin policy and request-size enforcement in API middleware. Verify approved browser requests, incompatible origins, non-browser clients, and too-large bodies.
- [x] AUDIT-002 — P2, API reliability. Standardize malformed JSON errors, safe unexpected error logs, and HTTP status handling. Verify malformed JSON, validation, and expected auth failures retain their status and envelope.
- [x] AUDIT-003 — P1, AI reliability. Apply a durable per-account budget to inference routes. Verify quota, retry timing, and isolation across test users before relying on it.
- [x] AUDIT-004 — P1, D1 integrity. Enforce same-project, non-self, acyclic dependencies on writes with a new migration, stable API conflicts, and concurrency and upgrade tests.
- [x] AUDIT-005 — P1, task correctness. Implement consistent `completedAt` transitions on ordinary and replacement writes. Verify transitions into and out of completion and unchanged timestamps on repeated completed updates.
- [x] AUDIT-006 — P1, AI proposal validation. Validate edges against retained entities in a replacement and preserve existing deletion preview rules. Verify deleted edge targets fail before persistence.
- [x] AUDIT-007 — P2, Scheduling Engine. Reject empty calendars and bound working-day advancement for large estimates. Verify normal dates, zero minutes, and invalid or out-of-range calendars.
- [x] AUDIT-008 — P2, core UX and integrity. Recover after authentication network failures and validate a complete phase reorder. Verify retry after a failed sign-in and rejection of partial phase orders.
- [x] AUDIT-009 — P2, planner reliability and performance. Fix failed dependency reads appearing empty. Reduce redundant detail requests and verify shared view data and failure behavior with the existing browser suites.
- [x] AUDIT-010 — P2, documentation and verification. Update API, feature index, and operational instructions and record all baseline and final checks.

- [x] AUDIT-011 — P1, dependency security. Replace affected `cross-spawn` and `esbuild` resolutions in the workspace. Acceptance requires a clean dependency scan and a passing build and Drizzle check. Priority reflects the tooling exposure and upstream severity.
- [x] AUDIT-012 — P1, release build. Preserve invitation-route prerendering by adding a Suspense boundary in the root layout. Verify the production build and the browser's prerendered Dashboard shell.
- [x] AUDIT-013 — P2, Timeline reliability. Compare normalized task dates against the displayed schedule, preserve absent date fields, and surface failed saves. Verify a failed drag sends only the changed task and shows feedback.
- [ ] AUDIT-014 — P2, performance follow-up. Profile planner hydration and whole-plan AI context using representative large workspaces. Acceptance requires documented request, payload, and latency budgets backed by measurements. Areas include the planner loader and AI Transformation.
- [ ] AUDIT-015 — P2, release data verification. Check an authorized production-like copy for invalid dependency edges and historic missing or stale task completion timestamps. Acceptance requires a documented compatibility report and, if necessary, a repair policy using available evidence. Areas include migration `0015` and the planning repositories.

- [x] AUDIT-016 — P1, AI confirmation. The initial AI create flow used to confirm all plans without milestones automatically. Always show review and only persist generated changes after **Apply plan**. Verify the no-milestone path in Playwright. Area: project creation and initial plan review.

- [x] BEHAVIOR-001 — P1, semantic operation intent. Normalize natural-language instructions into typed canonical operations, entity targets, scope, and requested changes. Support multiple operations and ambiguity detection. Preserve the original instruction for auditability.
- [x] BEHAVIOR-002 — P1, operation policy persistence. Derive backend policies from the original project, classified intent, and authenticated user. Persist validated operation plans and policy/prompt versions with proposals. Legacy proposals must not receive broader permissions.
- [x] BEHAVIOR-003 — P1, field-level integrity. Independently compare original and proposed snapshots. Reject missing existing records, unauthorized field changes, invalid scope, unauthorized deletion, and duplicate or replaced identities.
- [x] BEHAVIOR-004 — P1, confirmation-time enforcement. Remove generic `allowDeletions: true` confirmation behavior. Reapply the stored operation policy and revalidate every proposal immediately before transactional persistence.
- [ ] BEHAVIOR-005 — P1, operation semantics. Complete policy-aware planners for all canonical ADD, UPDATE, REMOVE, SPLIT, MERGE, MOVE, REORDER, RESCHEDULE, and DUPLICATE operations. The four recommended Project Transformation prompt IDs are now sent by Web and enforced by the backend; standalone operation coverage remains incomplete.
- [ ] BEHAVIOR-006 — P1, relationship preservation. Preserve labels, comments, dependencies, phase associations, milestones, and supported project relationships unless explicitly authorized to change them.
- [ ] BEHAVIOR-007 — P1, change preview. Replace low-level field lists with shared Web/Mobile category summaries for additions, updates, moves, reorder, removals, dependencies, milestones, and schedules.
- [ ] BEHAVIOR-008 — P1, comments and labels context. Add the minimum labels/comments context needed for accurate transformations without exposing secrets or internal ownership metadata.
- [x] BEHAVIOR-009 — P2, policy/prompt versioning. Persist global, operation, policy, and prompt versions. Reject or regenerate incompatible pending proposals safely.
- [ ] BEHAVIOR-010 — P1, regression/security testing. Cover semantic intent synonyms, multi-operation plans, split/merge preservation, missing records, unauthorized fields/deletion, stale/replayed proposals, ownership, transactions, and completed-task acknowledgment.
- [x] BEHAVIOR-011 — P1, Recommended Prompt behavior. The four prompt IDs now have operation-specific scope and rules; the backend receives and enforces the selected ID against the original snapshot and final proposal.
- [x] BEHAVIOR-012 — P1, split replacement safety. Stored policy controls split replacement; replacement mappings, proposal-local refs and snapshot-derived dependency migration are validated, and destructive confirmation is required before transactional persistence.
- [x] BEHAVIOR-013 — P1, shared proposal contract. Web and Mobile now receive and display replacement, dependency, ordering and schedule changes; Mobile also forwards deletion acknowledgment.

## 11. AI Agent Architecture Assessment

Assessment date: 2026-12-19.

The implementation now has 10 logical AI responsibility layers: orchestration, semantic intent, target resolution, operation planning, behavior rules, operation policy, deterministic validation, project context, scheduling, and human proposal approval. These are responsibility boundaries, not separate runtime agents.

Implemented in the current codebase:

- Project Transformation and Assistant use Generate/Preview/Confirm/Reject lifecycle boundaries.
- Gemini receives bounded, project-scoped, structured context and cannot directly access D1 or persist changes.
- Project AI stores operation intent, policy, prompt/policy versions, original snapshots and expiry with proposals.
- Confirmation revalidates ownership, expiry, project revision and the stored proposal.
- Destructive confirmations are acknowledged explicitly and legacy proposals do not receive a generic deletion bypass.
- Canonical operation variants exist for phase/task split, merge, move, reorder, reschedule and duplicate operations.
- An independent target-resolution service resolves exact IDs/names, simple scope, obvious large tasks and ambiguity/no-match outcomes.
- Deterministic validators protect project scope, IDs, completed tasks, dates, relationships and dependency cycles.
- The Scheduling Engine remains the authority for working-time and dependency calculations.
- Assistant read tools are separate from mutating proposal tools.

Remaining P1 gaps:

- Complete policy-aware operation planners for distinct split, merge, move, reorder, reschedule and duplicate behavior.
- Expand contextual target references beyond explicit names, IDs and simple scope words.
- Preserve labels, comments and milestones in the AI proposal validation and preview paths.
- Expand Web/Mobile preview categories for milestone and schedule details; current previews cover additions, updates, moves, removals, task replacements, ordering, and dependency changes.
- Add comments and labels as minimum relevant context without exposing ownership metadata.
- Add ambiguity, missing-target, replay, stale-policy, cross-project and split/merge regression coverage.
- Complete the broader BEHAVIOR-005 operation planners beyond the recommended prompt paths, especially standalone merge, move, reschedule and duplicate semantics.
- The task proposal schema has no task position field; task order is represented by array order. Dependency changes do have the canonical `UPDATE_DEPENDENCY` operation and are checked as relationship changes.

Architecture references:

- [Planie AI Agent Data Flow](../features/ai-agent-data-flow.md)
- [Planie AI Behavior and Prompt Architecture](../features/ai-agent-behavior-and-prompts.md)
- [AI Data Pipeline](../features/ai-data-pipeline.md)
- [Planie Assistant](../features/assistant.md)

The remaining BEHAVIOR-005 through BEHAVIOR-010 items remain the implementation checklist for broader gaps. The recommended prompt, split replacement safety and shared proposal contract work (BEHAVIOR-011 through BEHAVIOR-013) is implemented. No parent-child task relationship or database field is supported or needed.

## 12. Deferred Decisions

- Standalone Calendar scope and navigation. Existing dates and views are in scope for this audit.

## 13. Verification Results

Baseline checks started before application changes. AI generation and confirmation coverage uses provider substitutes. The Worker smoke run used an isolated local database.

| Check                                            | Baseline and intermediate observations                                                                                                                                                                                                                                    |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace TypeScript and explicit web TypeScript | Baseline passed.                                                                                                                                                                                                                                                          |
| ESLint                                           | Baseline passed.                                                                                                                                                                                                                                                          |
| API unit and integration                         | Baseline 103 passed. First verified expanded run 113 passed, including authenticated request boundaries, D1 dependency concurrency, and upgrade from 0014.                                                                                                                |
| Desktop and mobile Playwright                    | Baseline 40 passed. A later run caught loss of the initial Dashboard shell and an ambiguous selector in the sign-in test. Both were corrected.                                                                                                                            |
| Production build                                 | The first build failed on `/invite/[token]` in the pre-existing root shell. The Worker dry-run passed. After adding Suspense, both workspace builds passed.                                                                                                               |
| D1 and local Worker                              | Drizzle metadata passed. Wrangler applied all 16 migrations to a clean temporary local database. Local HTTP returned 200 for health, 401 for an anonymous Inbox request, 200 for sign-up, 201 for project creation, and 200 for the authenticated project plan request.   |
| Security                                         | No active tracked matches for the checked private-key or Gemini-key signatures. The history scan's sole embedded match was a PKCS#8 format marker in vendored JOSE code. It contained no private key material. The initial production advisory scan returned two reports. |

### Verification status

- Current recommended-prompt implementation checks: API, Web and Mobile TypeScript checks passed; focused AI and Assistant Vitest suites passed 96 tests across 8 files.
- Full repository ESLint passes with one existing warning in `apps/api/src/modules/ai/ai-usage.ts` (`no-console`). The changed AI, Web and Mobile source files pass without lint errors.
- The broader workspace, browser, database and production-readiness results in the table above were collected during the earlier baseline audit and have not been rerun for the latest AI changes.
### Evidence

- [HTTP audit and quota regression](../../apps/api/src/__tests__/api-audit.test.ts)
- [D1 upgrade regression](../../apps/api/src/__tests__/database-upgrade.test.ts)
- [Planner browser regression coverage](../../apps/web/e2e/planner-layout.spec.ts)
- [Migration 0015](../../packages/database/drizzle/migrations/0015_audit_integrity.sql)

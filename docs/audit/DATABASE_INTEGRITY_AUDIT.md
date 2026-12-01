# Database integrity audit

The Drizzle schema, SQL migrations, and D1 write paths were reviewed together. Production rows were outside the verification scope. An actual production copy should pass `PRAGMA foreign_key_check` and application-level checks for same-project references before release. The foreign-key check alone does not detect logical scoping errors.

## Relationship and deletion matrix

| Parent or operation | Current behavior | Policy rationale |
| --- | --- | --- |
| Project deletion | Phases, tasks, milestones, labels, project AI proposals, members, invitations, activity and project Inbox items cascade. Task-owned rows cascade through their tasks. Assistant conversations detach via `SET NULL` and retain messages. | Plan and access records have no independent lifecycle. Detaching preserves the user's conversation and leaves unrelated projects and conversations alone. |
| Phase deletion | Tasks remain and their phase assignment becomes null. Planning preserves the tasks explicitly and the phase FK uses `SET NULL`. Milestones belong to projects, with no phase FK. | A phase is a grouping mechanism. Task dependencies remain anchored to task IDs. |
| Task deletion | Both dependency directions, comments, task-label links and time entries cascade. Labels remain reusable in the project. Migration 0016 clears Inbox task links. Assistant messages and proposal payloads are historical JSON. | Task-owned rows follow the task. Historical notification text and read state are preserved. Existing proposal revision and object checks prevent applying a stale change. |
| User deletion | Account/session rows, owned projects, private templates, authored comments, member links, Inbox items, conversations, transformation proposals and inference budgets cascade. Task assignees, time-log authors and invitation redemption users are set null. | D1 preserves shared work and anonymous time totals. Account deletion uses a guarded batch and requires transferring shared projects first. |
| Conversation deletion | Messages and summaries cascade. Tool calls and active turn leases cascade through their parent messages. | Conversation-owned processing and history follow the conversation. Project data has an independent lifecycle. |
| Label deletion | Task-label pairs cascade. Tasks remain. | A label is shared project metadata. Pair keys prevent duplicates. |
| Auth verification, historical payloads and guard tables | Verification identifies its subject by a string. Assistant project scopes, historical message data, Inbox task IDs, and temporary SQL write guards also use scalar identifiers. | Some values represent historical context or in-batch validation. They need explicit retention and lifecycle rules when they contain user or project information. |

## Findings

- **DB-01 (P2)**. Migration 0016 detaches task links on deletion and nulls links to already-missing tasks. The upgrade fixture verifies preservation of existing notification text and read time, and the authenticated API fixture covers ordinary task deletion.
- **DB-02 (P2)**. Individual foreign keys protect object existence. Matching a task's project to its phase or label project, and matching an assignee to project membership, needs semantic validation. Ordinary writes validate scope and guard actor permissions. Future imports and alternate write paths need equivalent protection. Measure existing data before adding broader constraints that could reject legitimate cleanup.
- **DB-03 (P1)**. Product selected retain-and-restrict. Conversation and message rows remain stored. Scoped titles, message content, attachments to tool calls, and proposal metadata are visible only with current project access. Unlinked messages with verified scope remain visible. Migration 0017 adds title provenance. Older titles and messages with unknown provenance are retained and hidden. Users can set a new title on an unlinked or accessible conversation. Revoking access cannot retract copies already disclosed in an earlier response or elsewhere.
- **DB-04 (P2)**. Migration 0015 protects dependency insert and endpoint update for scope and cycles. Pair uniqueness and both task FKs already exist. Migration 0015 intentionally preserves historical edge rows. Validate the task-side project-change invariant and historical data on an isolated copy. Phase schedules stay independent of task dates.
- **Baseline**. Existing local D1 tests passed for phase deletion preserving tasks, role-gated writes, account-deletion ownership transfer, concurrent cycle rejection, migration 0014 upgrade, and completion timestamps across normal edits and replacement. Shared progress tests cover cancelled tasks, and all planner views use the shared Task records.

[Schema](../../packages/database/src/schema/index.ts) · [Account deletion](../../apps/api/src/modules/auth/account.repository.ts) · [Dependency integrity migration](../../packages/database/drizzle/migrations/0015_audit_integrity.sql)

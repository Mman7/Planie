# Shared package

`@repo/shared` contains the TypeScript types, status values, and pure domain helpers used across the web app, API, and mobile app. Import these helpers from `@repo/shared` so clients and server code apply the same rules. The package does not access the database or perform network requests.

## Public API

The package entry point, `packages/shared/src/index.ts`, exports:

- Project, phase, and task status and priority values, plus shared domain types such as `DomainTask`, `DomainPhase`, and `TaskDependency`.
- Progress helpers: `calculateProgress`, `calculatePhaseProgress`, and `calculateProjectProgress`.
- Phase status calculation: `calculatePhaseStatus`.
- Date validation: `isValidDateOnly`, `validateDateRange`, `validatePhaseDateRange`, and `isTaskOutsidePhaseDates`.
- `readEventStream` for consuming server-sent event response bodies.

## Progress and phase status

Progress is the rounded percentage of non-cancelled tasks marked `COMPLETED`. Cancelled tasks are excluded from both the numerator and denominator. An empty set of eligible tasks has 0% progress. Phase progress first selects tasks whose `phaseId` matches; project progress considers every supplied task.

`calculatePhaseStatus` returns `ON_HOLD` when the phase is on hold. Otherwise, it ignores cancelled and other phases' tasks. A phase with no eligible tasks is `NOT_STARTED`; it is `COMPLETED` when all eligible tasks are complete; it is `IN_PROGRESS` when at least one eligible task is in progress, in review, or complete. Remaining phases are `NOT_STARTED`.

## Date rules

Date-only values use `YYYY-MM-DD` and are validated as real calendar dates (for example, `2026-02-30` is invalid). `validateDateRange` accepts missing or null dates, validates any supplied dates, and rejects a start date later than the due date. Its result is `{ valid: true }` or `{ valid: false, error }`.

`isTaskOutsidePhaseDates` checks each supplied task start and due date against the phase's supplied bounds. Missing bounds or task dates impose no check. Date comparisons are lexicographic, which is valid for the required zero-padded date format; callers should validate inputs first.

## Server-sent event reader

`readEventStream(body)` is an async generator yielding `{ event, data }` objects from a `ReadableStream<Uint8Array>`. It supports chunk boundaries within frames, joins multiple `data:` lines with newlines, defaults unnamed events to `message`, and ignores frames without data. Frames are separated by a blank line. An unfinished final frame at end-of-stream is not emitted. A buffered frame larger than 256,000 characters throws an error. The reader is cancelled and its lock released when iteration ends or errors.

## Source

- [Package exports](../../packages/shared/src/index.ts)
- [Progress and status rules](../../packages/shared/src/domain)
- [Event stream parser](../../packages/shared/src/event-stream.ts)

# Scheduling engine

The `@repo/scheduling-engine` package provides pure TypeScript helpers for task dependencies and date-only due date calculation. The planner uses dependency helpers for validation and blocked indicators. Assistant uses the package when validating project proposals and calculating requested task deadlines.

## Dependency and blocked rules

A dependency `{ taskId, dependsOnTaskId }` means `taskId` requires `dependsOnTaskId` to finish first. `validateTaskDependency` rejects dependencies with missing tasks, tasks from different projects, self-dependencies, duplicates, and cycles. `validateProjectReassignmentDependencies` identifies the connected tasks that would leave a cross-project dependency if a task moved.

For example, if **Publish** depends on **Review**, **Publish** is blocked while **Review** exists and has any status other than `COMPLETED`. That includes a `CANCELLED` prerequisite. Complete **Review** or remove the dependency to clear that blocker. The blocked indicator considers direct prerequisites. `topologicalSortTaskIds` orders prerequisites ahead of dependents and raises `DependencyCycleError` if the supplied graph cannot be ordered.

## Working time and due dates

`calculateTaskDueDate(startDate, estimatedMinutes, workingTime)` takes and returns a `YYYY-MM-DD` calendar date. It begins at the supplied date, consumes a full day's capacity on each configured working day, and returns the day the estimate fits. The day's capacity is the time between start and end minus an enabled break. Non-working days are skipped for positive estimates. A zero-minute estimate returns the supplied valid start date.

For example, a Monday–Friday schedule from `09:00` to `17:00`, with a break from `12:00` to `13:00`, has 420 working minutes per day. A 480-minute task starting Friday, November 27, 2026, has a due date of Monday, November 30, 2026.

The engine uses Sunday `0` through Saturday `6`, matching `Date.getUTCDay()`. Settings stores working days with Monday `0` through Sunday `6`. The Assistant web client converts those indices before sending the schedule. The engine uses UTC internally to advance date-only values. The calculation models recurring weekdays and a daily break. Dates are whole days and tasks are calculated independently, so the calculation does not account for holiday exceptions, times of day on individual tasks, or workload shared between tasks.

## Assistant proposals

Assistant validates the resulting dependency graph for a proposed change. When an operation requests `calculateDueDate`, it also follows these rules.

1. The task needs a start date and an estimate. When working time is omitted, the API uses Monday–Friday, `09:00`–`17:00`, with no break.
2. Tasks are processed in dependency order. If a direct prerequisite has a later known due date, the task starts on that date. A prerequisite without a due date does not shift the task.
3. The engine computes the due date and the API validates the range. Other tasks keep their supplied dates, and phase dates are independent of task calculations.

Calculated dates appear in the proposed changes. The normal [Assistant confirmation flow](./assistant.md#proposal-lifecycle) applies before persisting them.

## Source and verification

- [Dependency helpers](../../packages/scheduling-engine/src/task-dependencies.ts) define graph validation, ordering, and blocker detection.
- [Working time calculation](../../packages/scheduling-engine/src/working-time.ts) defines weekday capacity and date handling.
- [Assistant scheduling](../../apps/api/src/modules/assistant/assistant.schedule.ts) defines the defaults, prerequisite date adjustment, and proposal errors.

Run the domain and Assistant tests from the repository root.

```bash
pnpm --filter api test src/__tests__/domain.test.ts src/modules/assistant/__tests__/assistant.service.test.ts
```

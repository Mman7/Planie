import { Priority, TaskStatus } from "@repo/shared";
import type { ApiDependency, ApiTask } from "../../../services/planning";
import {
  KANBAN_COLUMN_GAP,
  KANBAN_COLUMN_WIDTH,
  calculateKanbanInsertIndex,
  filterKanbanTasks,
  getBlockedTaskIds,
  isTaskOverdue,
  kanbanDestinationIndex,
  sortKanbanTasks,
  summarizeKanbanTasks,
} from "./kanban-utils";

function task(overrides: Partial<ApiTask> = {}): ApiTask {
  return {
    id: "task-1",
    projectId: "project-1",
    phaseId: null,
    assigneeId: null,
    title: "Prepare launch",
    description: null,
    status: TaskStatus.Todo,
    priority: Priority.Medium,
    startDate: null,
    dueDate: null,
    position: 0,
    estimatedMinutes: null,
    completedAt: null,
    ...overrides,
  };
}

describe("Kanban board rules", () => {
  it("only marks unfinished tasks with an earlier date as overdue", () => {
    expect(isTaskOverdue(task({ dueDate: "2026-12-08" }), "2026-12-09")).toBe(true);
    expect(isTaskOverdue(task({ dueDate: "2026-12-09" }), "2026-12-09")).toBe(false);
    expect(
      isTaskOverdue(task({ dueDate: "2026-12-08", status: TaskStatus.Completed }), "2026-12-09"),
    ).toBe(false);
  });

  it("filters search and board fields without changing source tasks", () => {
    const tasks = [
      task({
        id: "one",
        title: "Write release notes",
        phaseId: "phase-1",
        priority: Priority.High,
      }),
      task({
        id: "two",
        title: "Review launch plan",
        description: "Includes the release checklist",
        dueDate: "2026-12-01",
        assigneeId: "member-1",
      }),
      task({ id: "three", title: "Archive old drafts" }),
    ];

    expect(
      filterKanbanTasks(
        tasks,
        "release checklist",
        { priority: null, phaseId: null, overdueOnly: true, unassignedOnly: false },
        "2026-12-09",
      ).map((item) => item.id),
    ).toEqual(["two"]);
    expect(
      filterKanbanTasks(
        tasks,
        "",
        { priority: Priority.High, phaseId: "phase-1", overdueOnly: false, unassignedOnly: true },
        "2026-12-09",
      ).map((item) => item.id),
    ).toEqual(["one"]);
    expect(tasks).toHaveLength(3);
  });

  it("sorts copies by supported board criteria", () => {
    const tasks = [
      task({ id: "low", priority: Priority.Low, title: "Zulu", position: 2 }),
      task({ id: "urgent", priority: Priority.Urgent, title: "Alpha", position: 1 }),
    ];

    expect(sortKanbanTasks(tasks, "priority").map((item) => item.id)).toEqual(["urgent", "low"]);
    expect(sortKanbanTasks(tasks, "manual").map((item) => item.id)).toEqual(["urgent", "low"]);
    expect(tasks.map((item) => item.id)).toEqual(["low", "urgent"]);
  });

  it("maps drag coordinates to visible status columns and clamps edges", () => {
    const width = KANBAN_COLUMN_WIDTH + KANBAN_COLUMN_GAP;
    expect(kanbanDestinationIndex(-100)).toBe(0);
    expect(kanbanDestinationIndex(width * 2)).toBe(2);
    expect(kanbanDestinationIndex(width * 20)).toBe(4);
  });

  it("marks tasks blocked only while dependencies remain incomplete", () => {
    const completedDependencyTask = task({ id: "done", status: TaskStatus.Completed });
    const openDependencyTask = task({ id: "open", status: TaskStatus.InProgress });
    const blockedTask = task({ id: "blocked" });
    const dependencies: ApiDependency[] = [
      {
        id: "dependency-1",
        taskId: blockedTask.id,
        dependsOnTaskId: openDependencyTask.id,
        createdAt: "2026-12-09",
      },
      {
        id: "dependency-2",
        taskId: "also-done",
        dependsOnTaskId: completedDependencyTask.id,
        createdAt: "2026-12-09",
      },
    ];

    expect(
      getBlockedTaskIds([completedDependencyTask, openDependencyTask, blockedTask], dependencies),
    ).toEqual(new Set(["blocked"]));
  });

  it("calculates a Task insertion index from card geometry", () => {
    const tasks = [
      task({ id: "one", status: TaskStatus.InProgress, position: 0 }),
      task({ id: "two", status: TaskStatus.InProgress, position: 1 }),
      task({ id: "dragged", status: TaskStatus.Todo, position: 0 }),
    ];
    const layouts = new Map([
      ["one", { y: 100, height: 80 }],
      ["two", { y: 220, height: 80 }],
    ]);

    expect(
      calculateKanbanInsertIndex({
        tasks,
        status: TaskStatus.InProgress,
        draggedTaskId: "dragged",
        absoluteY: 150,
        layouts,
      }),
    ).toBe(1);
  });

  it("derives board summary values from existing tasks", () => {
    const tasks = [
      task({ id: "done", status: TaskStatus.Completed }),
      task({ id: "doing", status: TaskStatus.InProgress }),
      task({ id: "late", dueDate: "2026-12-01" }),
    ];
    expect(summarizeKanbanTasks(tasks, "2026-12-09")).toEqual({
      total: 3,
      completed: 1,
      inProgress: 1,
      overdue: 1,
    });
  });
});

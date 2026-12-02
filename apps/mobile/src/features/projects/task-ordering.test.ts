import type { ApiPhase, ApiTask } from "./services/planning";
import { TaskStatus } from "@repo/shared";
import {
  applyPlanChange,
  buildTaskMoveGroups,
  buildTaskStepGroups,
  moveItem,
  sortedPhases,
  tasksInPhase,
} from "./task-ordering";

function phase(id: string, position: number): ApiPhase {
  return {
    id,
    projectId: "p1",
    name: `Phase ${id}`,
    position,
    startDate: null,
    endDate: null,
    dueDate: null,
  } as unknown as ApiPhase;
}

function task(
  id: string,
  phaseId: string | null,
  position: number,
  extra: Partial<ApiTask> = {},
): ApiTask {
  return {
    id,
    projectId: "p1",
    title: `Task ${id}`,
    phaseId,
    position,
    status: "todo",
    priority: "medium",
    dueDate: "2025-01-10T00:00:00.000Z",
    ...extra,
  } as unknown as ApiTask;
}

const phases = [phase("a", 0), phase("b", 1)];
const tasks = [
  task("t1", "a", 0),
  task("t2", "a", 1),
  task("t3", "a", 2),
  task("t4", "b", 0),
  task("u1", null, 0),
];

describe("moveItem", () => {
  it("moves an item to a new index", () => {
    expect(moveItem(["x", "y", "z"], 0, 2)).toEqual(["y", "z", "x"]);
  });

  it("returns the same array for out-of-range or no-op moves", () => {
    const items = ["x", "y"];
    expect(moveItem(items, 0, 0)).toBe(items);
    expect(moveItem(items, 0, 5)).toBe(items);
  });
});

describe("phase ordering", () => {
  it("sorts phases by position", () => {
    expect(sortedPhases([phase("b", 1), phase("a", 0)]).map((p) => p.id)).toEqual(["a", "b"]);
  });

  it("applies a new phase order and leaves dates untouched", () => {
    const plan = { phases, tasks, dependencies: [] } as never;
    const next = applyPlanChange(plan, { type: "phases", phaseIds: ["b", "a"] });
    expect(next.phases.find((p) => p.id === "b")?.position).toBe(0);
    expect(next.phases.find((p) => p.id === "a")?.position).toBe(1);
    expect(next.phases.find((p) => p.id === "a")?.startDate).toBeNull();
  });
});

describe("task ordering", () => {
  it("builds a same-phase reorder with one group", () => {
    expect(buildTaskMoveGroups(tasks, "t3", "a", 0)).toEqual([
      { phaseId: "a", taskIds: ["t3", "t1", "t2"] },
    ]);
  });

  it("returns no groups when a move does not change order", () => {
    expect(buildTaskMoveGroups(tasks, "t1", "a", 0)).toEqual([]);
  });

  it("moves a task across phases", () => {
    expect(buildTaskMoveGroups(tasks, "t2", "b", 0)).toEqual([
      { phaseId: "a", taskIds: ["t1", "t3"] },
      { phaseId: "b", taskIds: ["t2", "t4"] },
    ]);
  });

  it("moves a task into Unassigned", () => {
    expect(buildTaskMoveGroups(tasks, "t4", null)).toEqual([
      { phaseId: "b", taskIds: [] },
      { phaseId: null, taskIds: ["u1", "t4"] },
    ]);
  });

  it("steps a task up and down within its phase, stopping at edges", () => {
    expect(buildTaskStepGroups(tasks, "t2", -1)).toEqual([
      { phaseId: "a", taskIds: ["t2", "t1", "t3"] },
    ]);
    expect(buildTaskStepGroups(tasks, "t1", -1)).toEqual([]);
    expect(buildTaskStepGroups(tasks, "t3", 1)).toEqual([]);
  });

  it("keeps dates and status unchanged when moving a task", () => {
    const moved = applyPlanChange(
      {
        phases,
        tasks: tasks.map((t) => (t.id === "t1" ? { ...t, status: TaskStatus.Completed } : t)),
        dependencies: [],
      },
      { type: "tasks", groups: buildTaskMoveGroups(tasks, "t1", "b") },
    );
    const t1 = moved.tasks.find((t) => t.id === "t1");
    expect(t1?.phaseId).toBe("b");
    expect(t1?.dueDate).toBe("2025-01-10T00:00:00.000Z");
    expect(t1?.status).toBe(TaskStatus.Completed);
  });

  it("never drops a task when moving it (no silent detach)", () => {
    const groups = buildTaskMoveGroups(tasks, "t2", null);
    const ids = groups.flatMap((g) => g.taskIds).sort();
    expect(ids).toEqual(["t1", "t2", "t3", "u1"]);
    expect(tasksInPhase(tasks, null).map((t) => t.id)).toEqual(["u1"]);
  });
});

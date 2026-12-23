import { describe, expect, it } from "vitest";
import { Priority, ProjectStatus, TaskStatus } from "@repo/shared";
import type { AIProjectContext } from "../services/project-context.service";
import type { TransformedProject } from "../schemas/project-ai.schema";
import { buildOrderingChanges } from "../services/project-ai.proposal";

const original: AIProjectContext = {
  project: {
    name: "Booking",
    description: null,
    status: ProjectStatus.Active,
    priority: Priority.Medium,
    startDate: null,
    dueDate: null,
  },
  phases: [{ id: "phase-1", name: "Build", description: null, startDate: null, dueDate: null }],
  tasks: [
    {
      id: "task-replaced",
      phaseId: "phase-1",
      title: "Implement booking API",
      description: null,
      status: TaskStatus.Todo,
      priority: Priority.Medium,
      estimatedMinutes: null,
      startDate: null,
      dueDate: null,
      dependencies: [],
    },
    {
      id: "task-payment",
      phaseId: "phase-1",
      title: "Add payment integration",
      description: null,
      status: TaskStatus.Todo,
      priority: Priority.Medium,
      estimatedMinutes: null,
      startDate: null,
      dueDate: null,
      dependencies: ["task-replaced"],
    },
    {
      id: "task-release",
      phaseId: "phase-1",
      title: "Prepare release",
      description: null,
      status: TaskStatus.Todo,
      priority: Priority.Medium,
      estimatedMinutes: null,
      startDate: null,
      dueDate: null,
      dependencies: ["task-payment"],
    },
  ],
};

function splitProposal(): TransformedProject {
  return {
    name: "Booking",
    description: null,
    phases: [
      {
        id: "phase-1",
        ref: null,
        name: "Build",
        description: null,
        startDate: null,
        dueDate: null,
      },
    ],
    tasks: [
      {
        id: "task-payment",
        ref: null,
        phaseId: "phase-1",
        phaseRef: null,
        title: "Add payment integration",
        description: null,
        status: TaskStatus.Todo,
        priority: Priority.Medium,
        estimatedMinutes: null,
        startDate: null,
        dueDate: null,
        dependencies: ["replacement-final"],
      },
      {
        id: "task-release",
        ref: null,
        phaseId: "phase-1",
        phaseRef: null,
        title: "Prepare release",
        description: null,
        status: TaskStatus.Todo,
        priority: Priority.Medium,
        estimatedMinutes: null,
        startDate: null,
        dueDate: null,
        dependencies: ["task-payment"],
      },
      ...["replacement-design", "replacement-reservation", "replacement-final"].map(
        (ref) => ({
          id: null,
          ref,
          phaseId: "phase-1",
          phaseRef: null,
          title: ref,
          description: null,
          status: TaskStatus.Todo,
          priority: Priority.Medium,
          estimatedMinutes: null,
          startDate: null,
          dueDate: null,
          dependencies: [],
        }),
      ),
    ],
  };
}

describe("buildOrderingChanges", () => {
  it("does not report retained tasks as reordered when a replaced task is removed", () => {
    expect(buildOrderingChanges(original, splitProposal())).toEqual([]);
  });

  it("reports an actual relative reorder among retained tasks", () => {
    const proposal = splitProposal();
    const payment = proposal.tasks.find((task) => task.id === "task-payment");
    const release = proposal.tasks.find((task) => task.id === "task-release");
    if (!payment || !release) throw new Error("Expected retained tasks");
    proposal.tasks = [release, payment, ...proposal.tasks.filter((task) => task.id === null)];
    expect(buildOrderingChanges(original, proposal)).toEqual([
      {
        entityType: "task",
        entityId: "task-payment",
        entityTitle: "Add payment integration",
        phaseName: "Build",
        fromPosition: 1,
        toPosition: 2,
      },
      {
        entityType: "task",
        entityId: "task-release",
        entityTitle: "Prepare release",
        phaseName: "Build",
        fromPosition: 2,
        toPosition: 1,
      },
    ]);
  });
});

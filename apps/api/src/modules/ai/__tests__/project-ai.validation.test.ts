import { describe, expect, it } from "vitest";
import { Priority, ProjectStatus, TaskStatus } from "@repo/shared";
import type { AIProjectContext } from "../services/project-context.service";
import { validateTransformedProject } from "../services/project-ai.validation";
import type { TransformedProject } from "../schemas/project-ai.schema";

const original: AIProjectContext = {
  project: {
    name: "Planner",
    description: "A project",
    status: ProjectStatus.Active,
    priority: Priority.High,
    startDate: null,
    dueDate: null,
  },
  phases: [{ id: "phase-1", name: "Build", description: null, startDate: null, dueDate: null }],
  tasks: [
    {
      id: "task-1",
      phaseId: "phase-1",
      title: "Build API",
      description: null,
      status: TaskStatus.Completed,
      priority: Priority.High,
      estimatedMinutes: null,
      startDate: null,
      dueDate: null,
      dependencies: [],
    },
  ],
};

function proposal(): TransformedProject {
  return {
    name: "Planner",
    description: "A project",
    phases: [
      {
        id: "phase-1",
        ref: null,
        name: "Build",
        description: null,
        startDate: null,
        dueDate: null,
      },
      {
        id: null,
        ref: "phase-new",
        name: "Testing",
        description: null,
        startDate: null,
        dueDate: null,
      },
    ],
    tasks: [
      {
        id: "task-1",
        ref: null,
        phaseId: "phase-1",
        phaseRef: null,
        title: "Build API",
        description: null,
        status: TaskStatus.Completed,
        priority: Priority.High,
        estimatedMinutes: null,
        startDate: "2026-12-01",
        dueDate: "2026-12-02",
        dependencies: [],
      },
      {
        id: null,
        ref: "task-new",
        phaseId: null,
        phaseRef: "phase-new",
        title: "Run API tests",
        description: null,
        status: TaskStatus.Todo,
        priority: Priority.Medium,
        estimatedMinutes: null,
        startDate: "2026-12-03",
        dueDate: "2026-12-04",
        dependencies: ["task-1"],
      },
    ],
  };
}

describe("validateTransformedProject", () => {
  it("accepts new referenced entities and preserves existing completed tasks", () => {
    expect(() => {
      validateTransformedProject(original, proposal());
    }).not.toThrow();
  });

  it("allows the AI to change dates on an existing phase", () => {
    const candidate = proposal();
    const existingPhase = candidate.phases.find((phase) => phase.id === "phase-1");
    if (existingPhase) {
      existingPhase.startDate = "2026-12-10";
      existingPhase.dueDate = "2026-12-12";
    }
    expect(() => {
      validateTransformedProject(original, candidate);
    }).not.toThrow();
  });

  it("rejects removal of an existing task", () => {
    const candidate = proposal();
    candidate.tasks = candidate.tasks.filter((task) => task.id !== "task-1");
    expect(() => {
      validateTransformedProject(original, candidate);
    }).toThrow("Existing tasks must be preserved");
  });

  it("rejects resetting a completed task", () => {
    const candidate = proposal();
    const completedTask = candidate.tasks.find((task) => task.id === "task-1");
    if (completedTask) completedTask.status = TaskStatus.Todo;
    expect(() => {
      validateTransformedProject(original, candidate);
    }).toThrow("Completed tasks must remain completed");
  });

  it("rejects changing the project name", () => {
    const candidate = proposal();
    candidate.name = "Renamed project";
    expect(() => {
      validateTransformedProject(original, candidate);
    }).toThrow("The project name cannot be changed by AI");
  });

  it("rejects dependency cycles", () => {
    const candidate = proposal();
    const completedTask = candidate.tasks.find((task) => task.id === "task-1");
    if (completedTask) completedTask.dependencies = ["task-new"];
    expect(() => {
      validateTransformedProject(original, candidate);
    }).toThrow("circular task dependencies");
  });

  it("rejects references to removed tasks even when deletion is allowed", () => {
    const candidate = proposal();
    candidate.tasks = candidate.tasks.filter((task) => task.id !== "task-1");
    expect(() => {
      validateTransformedProject(original, candidate, { allowDeletions: true });
    }).toThrow("unknown dependency");
  });

  it("accepts tasks with optional dates", () => {
    const candidate = proposal();
    candidate.tasks = candidate.tasks.map((task) => ({ ...task, startDate: null, dueDate: null }));
    expect(() => {
      validateTransformedProject(original, candidate);
    }).not.toThrow();
  });
});

import { describe, expect, it } from "vitest";
import { Priority, ProjectStatus, TaskStatus } from "@repo/shared";
import type { AIProjectContext } from "../services/project-context.service";
import { validateTransformedProject } from "../services/project-ai.validation";
import {
  isSplitRequest,
  normalizeSplitTaskReplacements,
  prepareProposal,
  validateOperationPlanMatchesInstruction,
  validateRecommendedPromptOperations,
} from "../services/project-ai.service";
import type { TransformedProject, TransformationIntent } from "../schemas/project-ai.schema";
import {
  resolveOperationPolicy,
  resolveTransformationIntent,
} from "../services/project-ai.behavior";
import { resolveTargets } from "../services/target-resolution.service";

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

function existingOnlyProposal(): TransformedProject {
  const candidate = proposal();
  candidate.phases = candidate.phases.filter((phase) => phase.id !== null);
  candidate.tasks = candidate.tasks
    .filter((task) => task.id !== null)
    .map((task) => ({ ...task, startDate: null, dueDate: null }));
  return candidate;
}

describe("split task proposals", () => {
  it("detects split instructions", () => {
    expect(isSplitRequest("split all phases into even smaller tasks")).toBe(true);
    expect(isSplitRequest("move tasks to a different phase")).toBe(false);
  });

  it("preserves existing tasks when splitting phases", () => {
    const candidate = proposal();
    candidate.tasks = candidate.tasks.filter((task) => task.id !== "task-1");

    const normalized = normalizeSplitTaskReplacements(
      original,
      candidate,
      "split all phases into smaller phases",
    );

    expect(normalized.tasks.some((task) => task.id === "task-1")).toBe(true);
  });

  it("turns title-changed existing tasks into replacements only when replacement is explicit", () => {
    const candidate = proposal();
    const existingTask = candidate.tasks.find((task) => task.id === "task-1");
    if (existingTask) existingTask.title = "Build API authentication";

    const normalized = normalizeSplitTaskReplacements(
      original,
      candidate,
      "split all tasks into smaller tasks and replace the original task",
    );
    const replacement = normalized.tasks.find((task) => task.ref?.startsWith("split-task-1-"));

    expect(replacement).toMatchObject({ id: null, title: "Build API authentication" });
  });

  it("preserves an explicitly targeted task removed by a split proposal", () => {
    const candidate = proposal();
    candidate.tasks = candidate.tasks.filter((task) => task.id !== "task-1");

    const normalized = normalizeSplitTaskReplacements(
      original,
      candidate,
      "split task task-1 (Build API) into smaller implementation tasks",
    );

    expect(normalized.tasks.some((task) => task.id === "task-1")).toBe(true);
  });

  it("restores omitted outgoing tasks and migrates their dependency to the final replacement", () => {
    const dependentTask: AIProjectContext["tasks"][number] = {
      id: "task-2",
      phaseId: "phase-1",
      title: "Deploy API",
      description: null,
      status: TaskStatus.Todo,
      priority: Priority.Medium,
      estimatedMinutes: null,
      startDate: null,
      dueDate: null,
      dependencies: ["task-1"],
    };
    const project = { ...original, tasks: [...original.tasks, dependentTask] };
    const candidate = existingOnlyProposal();
    candidate.tasks = [
      {
        id: null,
        ref: "replacement-first",
        phaseId: "phase-1",
        phaseRef: null,
        title: "Define API contract",
        description: null,
        status: TaskStatus.Todo,
        priority: Priority.Medium,
        estimatedMinutes: null,
        startDate: null,
        dueDate: null,
        dependencies: [],
      },
      {
        id: null,
        ref: "replacement-final",
        phaseId: "phase-1",
        phaseRef: null,
        title: "Implement API endpoint",
        description: null,
        status: TaskStatus.Todo,
        priority: Priority.Medium,
        estimatedMinutes: null,
        startDate: null,
        dueDate: null,
        dependencies: ["replacement-first"],
      },
    ];
    const intent: TransformationIntent = {
      operations: [
        {
          operation: "SPLIT_REPLACE",
          target: { entityType: "TASK", ids: ["task-1"] },
          scope: "TARGET_ONLY",
          requestedChanges: ["Split and replace task-1"],
          destructive: true,
          explicitlyAuthorizedDeletions: ["task-1"],
          replacementMappings: [
            {
              originalTaskId: "task-1",
              replacementTaskRefs: ["replacement-first", "replacement-final"],
              dependencyMapping: {
                incoming: [],
                outgoing: ["task-2"],
                firstReplacementRef: "replacement-first",
                finalReplacementRef: "replacement-final",
              },
            },
          ],
        },
      ],
      requiresClarification: false,
    };

    const normalized = normalizeSplitTaskReplacements(
      project,
      candidate,
      "Split task task-1 and replace the original",
      intent,
    );

    expect(normalized.tasks.some((task) => task.id === "task-1")).toBe(false);
    expect(normalized.tasks.find((task) => task.id === "task-2")).toMatchObject({
      title: "Deploy API",
      dependencies: ["replacement-final"],
    });
  });

  it("preserves the original task for a normal split", () => {
    const candidate = proposal();
    const existingTask = candidate.tasks.find((task) => task.id === "task-1");
    if (existingTask) existingTask.title = "Build API v2";

    const normalized = normalizeSplitTaskReplacements(
      original,
      candidate,
      "split this task into smaller tasks",
    );

    expect(normalized.tasks.find((task) => task.id === "task-1")?.title).toBe("Build API v2");
  });

  it("does not normalize normal edit proposals", () => {
    const candidate = proposal();
    const existingTask = candidate.tasks.find((task) => task.id === "task-1");
    if (existingTask) existingTask.title = "Build API v2";

    const normalized = normalizeSplitTaskReplacements(original, candidate, "rename this task");

    expect(normalized.tasks.find((task) => task.id === "task-1")?.title).toBe("Build API v2");
  });
});

describe("semantic operation intent", () => {
  it("resolves named QA and Development merge phases", () => {
    const mergeOriginal: AIProjectContext = {
      ...original,
      phases: [
        ...original.phases,
        { id: "qa", name: "QA", description: null, startDate: null, dueDate: null },
        {
          id: "development",
          name: "Development",
          description: null,
          startDate: null,
          dueDate: null,
        },
      ],
    };
    const intent = resolveTransformationIntent(
      "I want QA and development phases combine int one",
      undefined,
      mergeOriginal,
    );

    expect(intent.requiresClarification).toBe(false);
    expect(intent.operations[0]?.operation).toBe("MERGE_PHASE");
  });

  it("requires clarification for a generic merge without source entities", () => {
    const intent = resolveTransformationIntent("Merge all phases", undefined);

    expect(intent.requiresClarification).toBe(true);
    expect(intent.clarificationReason).toContain("source and destination entities");
  });

  it("detects multiple operations from natural language", () => {
    const intent = resolveTransformationIntent(
      "Duplicate the QA phase and reschedule its tasks",
      undefined,
    );

    expect(intent.operations.map((operation) => operation.operation)).toEqual([
      "RESCHEDULE",
      "DUPLICATE",
    ]);
  });

  it("normalizes remove intents to explicit destructive authorization", () => {
    const intent = resolveTransformationIntent(
      "Remove the Build API task",
      {
        operations: [
          {
            operation: "REMOVE",
            target: { entityType: "TASK", ids: ["task-1"] },
            scope: "TARGET_ONLY",
            requestedChanges: ["Remove task-1"],
            destructive: false,
            explicitlyAuthorizedDeletions: [],
          },
        ],
        requiresClarification: false,
      },
      original,
    );

    expect(intent.operations[0]).toMatchObject({
      destructive: true,
      explicitlyAuthorizedDeletions: ["task-1"],
    });
  });

  it("clarifies generic merge operations without source entities", () => {
    expect(() =>
      resolveTransformationIntent("Merge all phases", {
        operations: [
          {
            operation: "MERGE",
            target: { entityType: "PHASE", ids: [] },
            scope: "PROJECT_WIDE",
            requestedChanges: ["Merge all phases"],
            destructive: true,
            explicitlyAuthorizedDeletions: [],
          },
        ],
        requiresClarification: false,
      }),
    ).toThrow("Choose the source and destination entities");
  });

  it("accepts recommended quick prompts without a rewrite", () => {
    const prompts: { instruction: string; operations: string[] }[] = [
      {
        instruction:
          "Split this project into a small number of reasonable, logically ordered phases. Keep existing tasks where possible, assign them to the best-fitting phase, and add only tasks needed to make the phases coherent.",
        operations: [
          "SPLIT_PHASE",
          "MOVE_TASK",
          "REORDER_TASK",
          "REORDER_PHASE",
          "ADD_TASK",
          "ADD_PHASE",
        ],
      },
      {
        instruction:
          "Review this project and add the important missing tasks needed to complete it. Place each task in the most appropriate existing phase, creating a phase only if necessary.",
        operations: ["ADD_TASK", "ADD_PHASE"],
      },
      {
        instruction:
          "Identify tasks that are too broad and break them into smaller, actionable tasks while preserving the project's overall structure.",
        operations: ["SPLIT_REPLACE"],
      },
      {
        instruction:
          "Review the order of the project's phases and tasks, then arrange them into a practical sequence that reflects their dependencies.",
        operations: ["REORDER_TASK", "REORDER_PHASE"],
      },
    ];
    const ambiguous: TransformationIntent = {
      operations: [],
      requiresClarification: true,
      clarificationReason: "Which phase or task should change?",
    };

    for (const prompt of prompts) {
      const intent = resolveTransformationIntent(prompt.instruction, ambiguous, original);
      expect(intent.requiresClarification).toBe(false);
      expect(intent.operations.map((operation) => operation.operation)).toEqual(prompt.operations);
    }
  });

  it("keeps existing tasks when a quick prompt breaks work into smaller tasks", () => {
    const candidate = proposal();
    candidate.tasks = candidate.tasks.filter((task) => task.id !== "task-1");
    candidate.tasks.push({
      id: null,
      ref: "task-detail",
      phaseId: "phase-1",
      phaseRef: null,
      title: "Define the API contract",
      description: null,
      status: TaskStatus.Todo,
      priority: Priority.Medium,
      estimatedMinutes: null,
      startDate: null,
      dueDate: null,
      dependencies: [],
    });

    const normalized = normalizeSplitTaskReplacements(
      original,
      candidate,
      "Identify tasks that are too broad and break them into smaller, actionable tasks while preserving the project's overall structure.",
    );

    expect(normalized.tasks.some((task) => task.id === "task-1")).toBe(true);
    expect(normalized.tasks.some((task) => task.ref === "task-detail")).toBe(true);
  });

  it("recognizes plural status updates", () => {
    const intent: TransformationIntent = {
      operations: [
        {
          operation: "UPDATE",
          target: { entityType: "TASK", ids: ["task-1"] },
          scope: "TARGET_ONLY",
          requestedChanges: ["Update task priorities and statuses"],
          destructive: false,
          explicitlyAuthorizedDeletions: [],
        },
      ],
      requiresClarification: false,
    };

    const policy = resolveOperationPolicy(original, proposal(), intent);
    expect(policy.permissions.update).toContain("task.status");
  });

  it("limits reschedule policies to date fields", () => {
    const candidate = proposal();
    const intent: TransformationIntent = {
      operations: [
        {
          operation: "RESCHEDULE",
          target: { entityType: "TASK", ids: ["task-1"] },
          scope: "TARGET_ONLY",
          requestedChanges: ["Move the due date to 2026-12-12"],
          destructive: false,
          explicitlyAuthorizedDeletions: [],
        },
      ],
      requiresClarification: false,
    };

    const policy = resolveOperationPolicy(original, candidate, intent);
    expect(policy.permissions.update).toContain("task.dueDate");
    expect(policy.permissions.delete).toEqual([]);
  });

  it("requires explicit IDs for merge deletion", () => {
    const intent: TransformationIntent = {
      operations: [
        {
          operation: "MERGE",
          target: { entityType: "PHASE", ids: ["phase-1", "phase-2"] },
          scope: "TARGET_ONLY",
          requestedChanges: ["Merge phase-1 and phase-2"],
          destructive: true,
          explicitlyAuthorizedDeletions: [],
        },
      ],
      requiresClarification: false,
    };

    const policy = resolveOperationPolicy(original, proposal(), intent);
    expect(policy.permissions.delete).toEqual([]);
  });
});

describe("operation policy preservation", () => {
  it.each([
    ["name", "Build phase", "Delivery phase"],
    ["description", null, "Prepare and release the deliverable"],
    ["position", undefined, 1],
  ])("allows ORGANIZE_PHASES to update phase %s", (field, before, after) => {
    const candidate = proposal();
    const existingTask = candidate.tasks.find((item) => item.id === "task-1");
    if (existingTask) {
      existingTask.startDate = null;
      existingTask.dueDate = null;
    }
    const phase = candidate.phases.find((item) => item.id === "phase-1");
    if (!phase) throw new Error("Expected phase fixture");
    Object.assign(phase, { [field]: after });
    const policy = resolveOperationPolicy(
      original,
      candidate,
      {
        operations: [
          {
            operation: "UPDATE_PHASE",
            target: { entityType: "PHASE", ids: ["phase-1"] },
            scope: "TARGET_ONLY",
            requestedChanges: [`Update phase ${field}`],
            destructive: false,
            explicitlyAuthorizedDeletions: [],
          },
          {
            operation: "ADD_PHASE",
            target: { entityType: "PHASE", ids: [] },
            scope: "PROJECT_WIDE",
            requestedChanges: ["Add a phase if needed"],
            destructive: false,
            explicitlyAuthorizedDeletions: [],
          },
          {
            operation: "ADD_TASK",
            target: { entityType: "TASK", ids: [] },
            scope: "PROJECT_WIDE",
            requestedChanges: ["Add task if needed"],
            destructive: false,
            explicitlyAuthorizedDeletions: [],
          },
        ],
        requiresClarification: false,
      },
      "organize-phases",
    );
    expect(phase[field as keyof typeof phase]).toBe(after);
    expect(policy.permissions.update).toContain(`phase.${field}`);
    expect(() => {
      validateTransformedProject(original, candidate, { policy });
    }).not.toThrow();
    expect(before).not.toBe(after);
  });

  it("rejects date changes under ORGANIZE_PHASES", () => {
    const candidate = proposal();
    const existingTask = candidate.tasks.find((item) => item.id === "task-1");
    if (existingTask) {
      existingTask.startDate = null;
      existingTask.dueDate = null;
    }
    const phase = candidate.phases.find((item) => item.id === "phase-1");
    if (!phase) throw new Error("Expected phase fixture");
    phase.startDate = "2026-12-01";
    const intent: TransformationIntent = {
      operations: [
        {
          operation: "UPDATE_PHASE",
          target: { entityType: "PHASE", ids: ["phase-1"] },
          scope: "TARGET_ONLY",
          requestedChanges: ["Organize phase"],
          destructive: false,
          explicitlyAuthorizedDeletions: [],
        },
        {
          operation: "ADD_PHASE",
          target: { entityType: "PHASE", ids: [] },
          scope: "PROJECT_WIDE",
          requestedChanges: ["Add a phase if needed"],
          destructive: false,
          explicitlyAuthorizedDeletions: [],
        },
        {
          operation: "ADD_TASK",
          target: { entityType: "TASK", ids: [] },
          scope: "PROJECT_WIDE",
          requestedChanges: ["Add task if needed"],
          destructive: false,
          explicitlyAuthorizedDeletions: [],
        },
      ],
      requiresClarification: false,
    };
    const policy = resolveOperationPolicy(original, candidate, intent, "organize-phases");
    expect(() => {
      validateTransformedProject(original, candidate, { policy });
    }).toThrow("changed protected field startDate");
  });

  it("rejects dueDate changes under ORGANIZE_PHASES", () => {
    const candidate = existingOnlyProposal();
    const phase = candidate.phases.find((item) => item.id === "phase-1");
    if (!phase) throw new Error("Expected phase fixture");
    phase.dueDate = "2026-12-20";
    const policy = resolveOperationPolicy(
      original,
      candidate,
      {
        operations: [
          {
            operation: "UPDATE_PHASE",
            target: { entityType: "PHASE", ids: ["phase-1"] },
            scope: "TARGET_ONLY",
            requestedChanges: ["Organize phase and update due date"],
            destructive: false,
            explicitlyAuthorizedDeletions: [],
          },
        ],
        requiresClarification: false,
      },
      "organize-phases",
    );
    expect(policy.permissions.update).not.toContain("phase.dueDate");
    expect(() => {
      validateTransformedProject(original, candidate, { policy });
    }).toThrow("changed protected field dueDate");
  });

  it("rejects isOnHold changes under ORGANIZE_PHASES", () => {
    const candidate = existingOnlyProposal();
    const phase = candidate.phases.find((item) => item.id === "phase-1");
    if (!phase) throw new Error("Expected phase fixture");
    phase.isOnHold = true;
    const policy = resolveOperationPolicy(
      original,
      candidate,
      {
        operations: [
          {
            operation: "UPDATE_PHASE",
            target: { entityType: "PHASE", ids: ["phase-1"] },
            scope: "TARGET_ONLY",
            requestedChanges: ["Update phase organization"],
            destructive: false,
            explicitlyAuthorizedDeletions: [],
          },
        ],
        requiresClarification: false,
      },
      "organize-phases",
    );
    expect(() => {
      validateTransformedProject(original, candidate, { policy });
    }).toThrow("changed protected field isOnHold");
  });

  it("restores protected phase scheduling fields before validating an organize proposal", () => {
    const candidate = existingOnlyProposal();
    const phase = candidate.phases.find((item) => item.id === "phase-1");
    if (!phase) throw new Error("Expected phase fixture");
    phase.startDate = "2026-12-01";
    phase.dueDate = "2026-12-20";
    phase.isOnHold = true;

    const prepared = prepareProposal({
      original,
      providerResult: candidate,
      instruction:
        "Split this project into reasonable phases and place tasks in the best fitting phase.",
      recommendedPromptId: "organize-phases",
      aiIntent: {
        operations: [
          {
            operation: "UPDATE_PHASE",
            target: { entityType: "PHASE", ids: ["phase-1"] },
            scope: "PROJECT_WIDE",
            requestedChanges: ["Organize phase structure"],
            destructive: false,
            explicitlyAuthorizedDeletions: [],
          },
        ],
        requiresClarification: false,
      },
    });

    expect(prepared.result.phases.find((item) => item.id === "phase-1")).toMatchObject({
      startDate: null,
      dueDate: null,
      isOnHold: undefined,
    });
  });

  it("rejects UPDATE_PHASE under fill-gaps and break-down-tasks policies", () => {
    const updateIntent: TransformationIntent = {
      operations: [
        {
          operation: "UPDATE_PHASE",
          target: { entityType: "PHASE", ids: ["phase-1"] },
          scope: "TARGET_ONLY",
          requestedChanges: ["Rename phase"],
          destructive: false,
          explicitlyAuthorizedDeletions: [],
        },
      ],
      requiresClarification: false,
    };
    expect(() => {
      validateRecommendedPromptOperations("fill-gaps", updateIntent);
    }).toThrow("not allowed");
    expect(() => {
      validateRecommendedPromptOperations("break-down-tasks", updateIntent);
    }).toThrow("not allowed");
    expect(() => resolveOperationPolicy(original, proposal(), updateIntent, "fill-gaps")).toThrow(
      "not allowed for fill-gaps",
    );
  });

  it("accepts prompt-authorized UPDATE_PHASE even when the user text omits update verbs", () => {
    const intent: TransformationIntent = {
      operations: [
        {
          operation: "UPDATE_PHASE",
          target: { entityType: "PHASE", ids: ["phase-1"] },
          scope: "PROJECT_WIDE",
          requestedChanges: ["Improve phase organization"],
          destructive: false,
          explicitlyAuthorizedDeletions: [],
        },
      ],
      requiresClarification: false,
    };
    expect(() => {
      validateOperationPlanMatchesInstruction(
        intent,
        "Arrange work into a clearer project flow",
        "organize-phases",
      );
    }).not.toThrow();
    expect(() => {
      validateOperationPlanMatchesInstruction(intent, "Arrange work into a clearer project flow");
    }).toThrow("not supported by the user's instruction");
  });

  it("runs ORGANIZE_PHASES UPDATE_PHASE through policy generation and proposal validation", () => {
    const candidate = existingOnlyProposal();
    const phase = candidate.phases.find((item) => item.id === "phase-1");
    if (!phase) throw new Error("Expected phase fixture");
    phase.name = "Implementation";
    const prepared = prepareProposal({
      original,
      providerResult: candidate,
      instruction: "Arrange the phases into a clearer delivery structure",
      recommendedPromptId: "organize-phases",
      aiIntent: {
        operations: [
          {
            operation: "UPDATE_PHASE",
            target: { entityType: "PHASE", ids: ["phase-1"] },
            scope: "TARGET_ONLY",
            requestedChanges: ["Rename the phase to Implementation"],
            destructive: false,
            explicitlyAuthorizedDeletions: [],
          },
        ],
        requiresClarification: false,
      },
    });
    expect(prepared.result.phases.find((item) => item.id === "phase-1")?.name).toBe(
      "Implementation",
    );
    expect(prepared.policy.operationPlan[0]?.operation).toBe("UPDATE_PHASE");
    expect(prepared.policy.permissions.update).toContain("phase.name");
  });

  it.each(["omitted", "null-id", "temporary-ref", "duplicate-id", "unknown-id"] as const)(
    "rejects an ORGANIZE_PHASES proposal with an %s phase identity",
    (identityCase) => {
      const candidate = proposal();
      const policy = resolveOperationPolicy(
        original,
        candidate,
        {
          operations: [
            {
              operation: "ADD_PHASE",
              target: { entityType: "PHASE", ids: [] },
              scope: "PROJECT_WIDE",
              requestedChanges: ["Organize phases"],
              destructive: false,
              explicitlyAuthorizedDeletions: [],
            },
          ],
          requiresClarification: false,
        },
        "organize-phases",
      );
      const existing = candidate.phases.find((phase) => phase.id === "phase-1");
      if (!existing) throw new Error("Expected phase fixture");
      if (identityCase === "omitted")
        candidate.phases = candidate.phases.filter((phase) => phase.id !== "phase-1");
      if (identityCase === "null-id") Object.assign(existing, { id: null, ref: "phase-existing" });
      if (identityCase === "temporary-ref") existing.ref = "phase-existing";
      if (identityCase === "duplicate-id") candidate.phases.push({ ...existing });
      if (identityCase === "unknown-id")
        candidate.phases.push({ ...existing, id: "phase-unknown", ref: null });
      expect(() => {
        validateTransformedProject(original, candidate, { allowDeletions: true, policy });
      }).toThrow();
    },
  );

  it("does not treat proposal array order as phase identity", () => {
    const candidate = proposal();
    const existingTask = candidate.tasks.find((item) => item.id === "task-1");
    if (existingTask) {
      existingTask.startDate = null;
      existingTask.dueDate = null;
    }
    candidate.phases = [...candidate.phases].reverse();
    const policy = resolveOperationPolicy(
      original,
      candidate,
      {
        operations: [
          {
            operation: "ADD_PHASE",
            target: { entityType: "PHASE", ids: [] },
            scope: "PROJECT_WIDE",
            requestedChanges: ["Organize phases"],
            destructive: false,
            explicitlyAuthorizedDeletions: [],
          },
          {
            operation: "REORDER_PHASE",
            target: { entityType: "PHASE", ids: ["phase-1"] },
            scope: "PROJECT_WIDE",
            requestedChanges: ["Reorder phases"],
            destructive: false,
            explicitlyAuthorizedDeletions: [],
          },
          {
            operation: "ADD_TASK",
            target: { entityType: "TASK", ids: [] },
            scope: "PROJECT_WIDE",
            requestedChanges: ["Add task if needed"],
            destructive: false,
            explicitlyAuthorizedDeletions: [],
          },
        ],
        requiresClarification: false,
      },
      "organize-phases",
    );
    expect(() => {
      validateTransformedProject(original, candidate, { policy });
    }).not.toThrow();
  });

  it("does not permit phase deletion or replacement for organize-phases", () => {
    const candidate = proposal();
    candidate.phases = candidate.phases.filter((phase) => phase.id !== "phase-1");
    candidate.phases.push({
      id: null,
      ref: "phase-replacement",
      name: "Build",
      description: null,
      startDate: null,
      dueDate: null,
    });
    const intent: TransformationIntent = {
      operations: [
        {
          operation: "ADD_PHASE",
          target: { entityType: "PHASE", ids: [] },
          scope: "PROJECT_WIDE",
          requestedChanges: ["Add a phase"],
          destructive: false,
          explicitlyAuthorizedDeletions: [],
        },
      ],
      requiresClarification: false,
    };
    const policy = resolveOperationPolicy(original, candidate, intent, "organize-phases");

    expect(policy.permissions.delete).toEqual([]);
    expect(() => {
      validateTransformedProject(original, candidate, { policy });
    }).toThrow("ORGANIZE_PHASES proposal must preserve existing Phase phase-1");
  });

  it("rejects SPLIT_PHASE for the non-destructive organize-phases prompt", () => {
    const intent: TransformationIntent = {
      operations: [
        {
          operation: "SPLIT_PHASE",
          target: { entityType: "PHASE", ids: ["phase-1"] },
          scope: "TARGET_ONLY",
          requestedChanges: ["Split phase into phases"],
          destructive: false,
          explicitlyAuthorizedDeletions: [],
        },
      ],
      requiresClarification: false,
    };

    expect(() => {
      validateRecommendedPromptOperations("organize-phases", intent);
    }).toThrow("not allowed for the organize-phases prompt");
  });

  it("rejects task title changes during a MOVE operation", () => {
    const candidate = proposal();
    candidate.phases = candidate.phases.filter((phase) => phase.id !== null);
    candidate.tasks = candidate.tasks.filter((task) => task.id !== null);
    const task = candidate.tasks.find((item) => item.id === "task-1");
    if (task) task.title = "Renamed by AI";
    const intent: TransformationIntent = {
      operations: [
        {
          operation: "MOVE",
          target: { entityType: "TASK", ids: ["task-1"] },
          scope: "TARGET_ONLY",
          requestedChanges: ["Move task-1 to phase-1"],
          destructive: false,
          explicitlyAuthorizedDeletions: [],
        },
      ],
      requiresClarification: false,
    };
    const policy = resolveOperationPolicy(original, candidate, intent);

    expect(() => {
      validateTransformedProject(original, candidate, { policy });
    }).toThrow("protected field title");
  });

  it("rejects missing tasks for a SPLIT_PHASE operation", () => {
    const candidate = proposal();
    candidate.tasks = candidate.tasks.filter((task) => task.id !== "task-1");
    const intent: TransformationIntent = {
      operations: [
        {
          operation: "SPLIT",
          target: { entityType: "PHASE", ids: ["phase-1"] },
          scope: "TARGET_ONLY",
          requestedChanges: ["Split phase-1 into smaller phases"],
          destructive: false,
          explicitlyAuthorizedDeletions: [],
        },
      ],
      requiresClarification: false,
    };
    const policy = resolveOperationPolicy(original, candidate, intent);

    expect(() => {
      validateTransformedProject(original, candidate, {
        allowDeletions: true,
        policy,
      });
    }).toThrow("removed without authorization");
  });
});

describe("target resolution", () => {
  it("resolves an exact task name", () => {
    expect(resolveTargets(original, "Break down the Build API task", "TASK")).toMatchObject({
      status: "RESOLVED",
      ids: ["task-1"],
    });
  });

  it("resolves project-wide broad-task breakdown requests to all large tasks", () => {
    const task = original.tasks[0];
    if (!task) throw new Error("Expected a task fixture");
    const project = {
      ...original,
      tasks: [
        { ...task, status: TaskStatus.Todo, estimatedMinutes: 300 },
        {
          ...task,
          id: "task-large-2",
          title: "Prepare launch",
          status: TaskStatus.Todo,
          estimatedMinutes: 360,
        },
      ],
    };

    expect(
      resolveTargets(
        project,
        "Identify tasks that are too broad and break them into smaller, actionable tasks while preserving the project's overall structure.",
        "TASK",
      ),
    ).toMatchObject({ status: "RESOLVED", ids: [task.id, "task-large-2"] });
  });

  it("resolves an explicit project-local ID", () => {
    expect(resolveTargets(original, "Move task-1", "TASK", ["task-1"])).toMatchObject({
      status: "RESOLVED",
      ids: ["task-1"],
    });
  });

  it("rejects a cross-project or unknown ID", () => {
    expect(resolveTargets(original, "Update task-2", "TASK", ["task-2"])).toMatchObject({
      status: "NOT_FOUND",
    });
  });
});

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

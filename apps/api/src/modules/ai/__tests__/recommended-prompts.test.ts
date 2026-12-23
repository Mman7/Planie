import { describe, expect, it } from "vitest";
import type {
  OperationIntent,
  OperationType,
  TransformationIntent,
} from "../schemas/project-ai.schema";
import { buildProjectTransformationPrompt } from "../prompts/project-transformation.prompt";
import {
  inferSemanticRecommendedPrompt,
  validateRecommendedPromptOperations,
} from "../services/project-ai.service";

function operation(operationType: OperationType): OperationIntent {
  return {
    operation: operationType,
    target: { entityType: "TASK", ids: [] },
    scope: "PROJECT_WIDE",
    requestedChanges: [],
    destructive: operationType === "SPLIT_REPLACE",
    explicitlyAuthorizedDeletions: [],
  };
}

function intent(...operations: OperationType[]): TransformationIntent {
  return {
    operations: operations.map(operation),
    requiresClarification: false,
  };
}

describe("recommended prompt operation boundaries", () => {
  it("classifies manually typed phase organization semantically", () => {
    expect(inferSemanticRecommendedPrompt("Please organize the project phases")).toBe(
      "organize-phases",
    );
    expect(inferSemanticRecommendedPrompt("Organize the phases into a clearer structure")).toBe(
      "organize-phases",
    );
  });
  it.each([
    ["organize-phases", ["ADD_PHASE", "UPDATE_PHASE", "MOVE_TASK", "REORDER_PHASE", "ADD_TASK"]],
    ["fill-gaps", ["ADD_TASK", "ADD_PHASE"]],
    ["break-down-tasks", ["SPLIT_REPLACE"]],
    ["improve-sequence", ["REORDER_TASK", "REORDER_PHASE", "UPDATE_DEPENDENCY"]],
  ] as const)("accepts only the operation family for %s", (promptId, allowed) => {
    expect(() => {
      validateRecommendedPromptOperations(promptId, intent(...allowed));
    }).not.toThrow();

    const disallowed = promptId === "fill-gaps" ? "SPLIT_REPLACE" : "REMOVE";
    expect(() => {
      validateRecommendedPromptOperations(promptId, intent(disallowed));
    }).toThrow("not allowed");
  });

  it("includes the selected prompt ID and operation rules in the provider prompt", () => {
    const prompt = buildProjectTransformationPrompt({}, "Add missing tasks", "fill-gaps");
    expect(prompt).toContain("Selected Recommended Prompt ID: fill-gaps");
    expect(prompt).toContain("Canonical intent FILL_PROJECT_GAPS");
    expect(prompt).toContain(
      "without splitting, replacing, duplicating, or rewriting existing work",
    );
  });
});

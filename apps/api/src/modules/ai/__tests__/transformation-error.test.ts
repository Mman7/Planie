import { describe, expect, it } from "vitest";
import { ConflictError, NotFoundError } from "../../../lib/errors";
import {
  classifyTransformationError,
  TransformationError,
} from "../transformation-error";

describe("classifyTransformationError", () => {
  it("classifies intent compliance failures with a safe suggested action", () => {
    const result = classifyTransformationError(
      new ConflictError("OPERATION_NOT_REQUESTED", "Operation UPDATE_PHASE is not supported."),
    );
    expect(result).toBeInstanceOf(TransformationError);
    expect(result).toMatchObject({
      category: "INTENT_COMPLIANCE_FAILED",
      recoverable: false,
      retryAttempted: false,
      suggestedAction: "Clarify the requested operation and its target.",
    });
  });

  it("classifies missing project targets as incomplete context", () => {
    expect(
      classifyTransformationError(new NotFoundError("TARGET_NOT_FOUND", "Target not found")),
    ).toMatchObject({ category: "CONTEXT_INCOMPLETE" });
  });

  it("does not convert unknown backend errors into client-facing details", () => {
    expect(classifyTransformationError(new Error("private details"))).toBeUndefined();
  });
});

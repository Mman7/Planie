import { AppError } from "../../lib/errors";

export type TransformationFailureCategory =
  | "REQUEST_INVALID"
  | "CONTEXT_INCOMPLETE"
  | "UNSUPPORTED_OPERATION"
  | "POLICY_VIOLATION"
  | "PROPOSAL_SCHEMA_INVALID"
  | "INTENT_COMPLIANCE_FAILED"
  | "DOMAIN_INVARIANT_FAILED"
  | "CONCURRENCY_CONFLICT"
  | "BACKEND_INTERNAL_ERROR";

export class TransformationError extends AppError {
  public constructor(
    code: string,
    message: string,
    status: number,
    public readonly category: TransformationFailureCategory,
    public readonly operation?: string,
    public readonly targetId?: string,
    public readonly recoverable = false,
    public readonly retryAttempted = false,
    public readonly suggestedAction?: string,
  ) {
    super(code, message, status);
    this.name = "TransformationError";
  }
}

const POLICY_CODES = new Set([
  "RECOMMENDED_PROMPT_OPERATION_MISMATCH",
  "UNAUTHORIZED_FIELD_CHANGE",
  "UNAUTHORIZED_ENTITY_DELETION",
  "DESTRUCTIVE_APPROVAL_REQUIRED",
  "SPLIT_REPLACEMENT_NOT_REQUESTED",
]);

const INTENT_CODES = new Set([
  "OPERATION_NOT_REQUESTED",
  "AMBIGUOUS_TARGET",
  "CLARIFICATION_REQUIRED",
]);

const DOMAIN_CODES = new Set([
  "INVALID_PHASE",
  "INVALID_DEPENDENCY",
  "CIRCULAR_DEPENDENCY",
  "INVALID_DATE",
  "INVALID_DATE_RANGE",
  "COMPLETED_TASK_RESET",
  "DUPLICATE_TASK_ID",
  "DUPLICATE_PHASE_ID",
]);

export function classifyTransformationError(error: unknown): TransformationError | undefined {
  if (!(error instanceof AppError)) return undefined;
  if (error instanceof TransformationError) return error;

  let category: TransformationFailureCategory = "DOMAIN_INVARIANT_FAILED";
  let suggestedAction: string | undefined;
  if (error.code === "STALE_PROPOSAL" || error.code === "PROJECT_REVISION_CONFLICT") {
    category = "CONCURRENCY_CONFLICT";
    suggestedAction = "Generate a new proposal from the current project state.";
  } else if (error.code === "AI_INVALID_OUTPUT") {
    category = "PROPOSAL_SCHEMA_INVALID";
  } else if (POLICY_CODES.has(error.code)) {
    category = "POLICY_VIOLATION";
  } else if (INTENT_CODES.has(error.code)) {
    category = "INTENT_COMPLIANCE_FAILED";
    suggestedAction = "Clarify the requested operation and its target.";
  } else if (error.code === "TARGET_NOT_FOUND" || error.code === "PROJECT_NOT_FOUND") {
    category = "CONTEXT_INCOMPLETE";
    suggestedAction = "Check that the target exists in this project.";
  } else if (error.code === "REQUEST_INVALID" || error.code === "VALIDATION_ERROR") {
    category = "REQUEST_INVALID";
  } else if (error.status >= 500) {
    category = "BACKEND_INTERNAL_ERROR";
  } else if (DOMAIN_CODES.has(error.code)) {
    category = "DOMAIN_INVARIANT_FAILED";
  }

  return new TransformationError(
    error.code,
    error.message,
    error.status,
    category,
    undefined,
    undefined,
    false,
    false,
    suggestedAction,
  );
}

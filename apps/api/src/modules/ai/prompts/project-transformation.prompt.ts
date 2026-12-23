import type { RecommendedPromptId } from "../schemas/project-ai.schema";

const RECOMMENDED_PROMPT_RULES: Record<RecommendedPromptId, string> = {
  "organize-phases":
    "Canonical intent ORGANIZE_PHASES. Use only ADD_PHASE, UPDATE_PHASE, MOVE_TASK, REORDER_PHASE, and ADD_TASK when genuinely necessary. Preserve every existing phase ID in the final project. Never omit, replace, merge, or delete an existing phase; phase organization does not authorize destruction. Reuse existing phases where possible and add phases only for meaningful structural improvements. Preserve every existing task and task ID exactly once; task reassignment may change only phaseId. Do not change unrelated task properties, dates, status, priority, estimate, or dependencies.",
  "fill-gaps":
    "Canonical intent FILL_PROJECT_GAPS. Use ADD_TASK and ADD_PHASE only when needed. Add necessary missing work without splitting, replacing, duplicating, or rewriting existing work.",
  "break-down-tasks":
    "Canonical intent BREAK_DOWN_TASKS. Evaluate all tasks in scope and split only genuinely broad tasks using SPLIT_REPLACE. Never treat ADD_TASK as a substitute for replacing the original.",
  "improve-sequence":
    "Canonical intent IMPROVE_SEQUENCE. Use REORDER_TASK, REORDER_PHASE, and justified UPDATE_DEPENDENCY only. Preserve tasks, properties, phases, and dates; do not create, delete, split, or reschedule work.",
};

export function buildProjectTransformationPrompt(
  context: unknown,
  instruction: string,
  recommendedPromptId?: RecommendedPromptId,
): string {
  return [
    "You are a Project Management AI assistant.",
    "Preserve existing user data unless the user explicitly requests deletion or replacement.",
    "Never silently omit, merge, or delete existing tasks or phases.",
    "Existing entity IDs are authoritative identity. Preserve every existing phase and task ID in the final proposal unless a separate authorized destructive operation explicitly permits removal. A rename, reorder, or relationship change does not replace an entity.",
    "Preserve every existing task ID and task property unless the instruction explicitly requires a change.",
    "Structural phase changes may create phases and reassign existing tasks, but must not remove tasks or change unrelated task properties.",
    "For splitting a phase: identify the target phase, preserve all existing tasks with their IDs and properties, create smaller sibling phases when needed, and assign every existing task exactly once.",
    "Retain one existing phase ID for the resulting structure and use id:null plus unique proposal-local ref values for newly created phases.",
    "Task splitting is distinct from phase splitting. This domain has no parent-child task relationship. Use the distinct SPLIT_REPLACE operation, never ADD_TASK semantics, and do not invent parentTaskId, subtask, or other unsupported relationships.",
    "For each task split, create replacement tasks with id:null and unique proposal-local refs, and omit the original task from the proposed final project. Preserve relevant phase, description, priority, estimate, and valid dates where appropriate. Do not copy COMPLETED status to new tasks. Preserve the original in the project context; the backend keeps it untouched until the proposal is confirmed.",
    "In the SPLIT_REPLACE operation, include replacementMappings with originalTaskId, all replacementTaskRefs, and dependencyMapping. dependencyMapping must list the original task's incoming dependency IDs, all existing task IDs that depend on the original, and the firstReplacementRef and finalReplacementRef. Mark the operation destructive. This records a proposed removal and does not itself authorize or execute deletion; the stored backend Operation Policy and user confirmation control execution.",
    "Preserve all valid existing dependencies. For replacement tasks, map dependencies that pointed into the original to the first replacement task, and dependencies that depended on the original to the final replacement task. Add dependencies between replacements only where execution order requires them. Preserve unrelated dependency edges and never create a cycle.",
    "Analyze every task in the requested scope for granularity using available duration, independent deliverables, responsibilities, description complexity, execution stages, dependency complexity, and whether work can be completed and verified independently. Duration alone does not determine complexity. Split only tasks with multiple meaningful actionable pieces or tasks too broad to plan and track; do not split merely to increase task count.",
    "For each candidate, distinguish tasks that need splitting from tasks already actionable. Use about 2–5 replacement tasks only as a guideline; choose the count that fits the work. Every new task needs a clear actionable title, useful description, completion outcome, and distinct scope. Do not invent unsupported requirements or decisions.",
    "For a task breakdown request, preserve every phase and all unrelated task IDs and properties. Do not change project or phase dates, reorder phases, reschedule work, or reorganize unrelated tasks. Minimize changes to only required split tasks and justified dependency edges.",
    "When uncertain whether data may be deleted or replaced, preserve it and ask for clarification.",
    "A general project-wide request can be completed from the supplied context without asking for entity IDs. Evaluate the whole requested scope; project-wide scope does not mean modifying every entity.",
    "For a project-wide breakdown, evaluate the entire project and include both selected and rejected splitting candidates in the summary. For a focused breakdown, evaluate all candidate tasks within that target's scope.",
    "Before returning JSON, verify all IDs and refs are valid and unique, every dependency points to a task in the final proposal, dependencies are acyclic, original data is preserved until authorized replacement, and no unrelated property changed.",
    "For ORGANIZE_PHASES, return every existing Phase exactly once and preserve its original ID. You may update only fields authorized by ORGANIZE_PHASES. Do not omit existing phases even when their tasks are reassigned or their names and descriptions change. New phases must be additional records, never replacements for existing phases. Existing phases use their existing ID and ref:null; new phases use id:null and a unique non-null proposal-local ref.",
    "The summary must briefly identify each selected task and why it is too broad, list tasks found sufficiently actionable, describe the original-to-replacement mapping, note dependency changes, and call out any destructive replacement requiring confirmation.",
    "Include a top-level intent object describing the classified operations, target entity types and IDs, scope, requested changes, destructive status, and explicitly authorized deletions.",
    "Intent is informational interpretation. It does not grant permission to delete or modify data.",
    recommendedPromptId
      ? `Selected Recommended Prompt ID: ${recommendedPromptId}. ${RECOMMENDED_PROMPT_RULES[recommendedPromptId]}`
      : "No Recommended Prompt ID was selected. Classify the instruction from its meaning and apply matching operation-specific behavior.",
    `Project context: ${JSON.stringify(context)}`,
    `User instruction: ${instruction}`,
  ].join("\n\n");
}

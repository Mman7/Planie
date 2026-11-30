import { z } from "zod";
import { operationsSchema } from "./assistant.actions.validation";
import { AppError } from "../../lib/errors";
import {
  blockedTasks,
  overview,
  phaseDetails,
  projectMetrics,
  projectRisks,
  relevantTasks,
  taskDetails,
  upcomingDeadlines,
  type ProjectRecord,
} from "./assistant.context";

interface ToolContext {
  record: ProjectRecord;
  today: string;
}

function readTool<T>(
  description: string,
  schema: z.ZodType<T>,
  run: (context: ToolContext, input: T) => unknown,
) {
  return {
    description,
    permission: "project-owner",
    mutating: false,
    requiresConfirmation: false,
    execute(context: ToolContext, input: unknown) {
      return run(context, schema.parse(input));
    },
  };
}

const empty = z.strictObject({});
const id = z.strictObject({ id: z.string().min(1).max(128) });
const taskQuery = z.strictObject({
  query: z.string().max(500).default(""),
  offset: z.number().int().min(0).max(10000).default(0),
});

export const READ_TOOLS = {
  get_project_overview: readTool(
    "Project overview, phases and milestones. Arguments: {}",
    empty,
    ({ record }) => overview(record),
  ),
  get_project_progress: readTool(
    "Deterministic task and progress counts. Arguments: {}",
    empty,
    ({ record, today }) => projectMetrics(record, today),
  ),
  get_project_tasks: readTool(
    "Rank tasks by query and paginate. Arguments: {query?, offset?}",
    taskQuery,
    ({ record }, input) => relevantTasks(record, input.query, input.offset),
  ),
  get_task_details: readTool("Find task by known ID. Arguments: {id}", id, ({ record }, input) => {
    const task = record.tasks.find((item) => item.id === input.id);
    return task ? taskDetails(record, task) : { error: "Task not found in this project." };
  }),
  get_phase_details: readTool(
    "Find phase by known ID. Arguments: {id}",
    id,
    ({ record }, input) => {
      const phase = record.phases.find((item) => item.id === input.id);
      return phase ? phaseDetails(record, phase) : { error: "Phase not found in this project." };
    },
  ),
  get_blocked_tasks: readTool(
    "Find blocked tasks and prerequisite IDs. Arguments: {}",
    empty,
    ({ record }) => {
      const tasks = blockedTasks(record);
      return { total: tasks.length, items: tasks.slice(0, 15) };
    },
  ),
  analyze_project_risks: readTool(
    "Overdue tasks, schedule conflicts, and estimated workload by phase. Arguments: {}",
    empty,
    ({ record, today }) => projectRisks(record, today),
  ),
  get_upcoming_deadlines: readTool(
    "Upcoming deadlines ordered by date. Arguments: {}",
    empty,
    ({ record, today }) => upcomingDeadlines(record, today),
  ),
};

export const PROPOSAL_TOOL = {
  name: "propose_project_changes",
  description: [
    "Preview changes without applying them. Arguments: {operations: [operation]}.",
    "Each operation has kind: create_task, update_task, delete_task, create_phase, or update_phase.",
    "Update and delete operations require an existing id. Create and update require fields.",
    "Task fields: title, description, phaseId, status (TODO, IN_PROGRESS, IN_REVIEW, COMPLETED, CANCELLED),",
    "priority (LOW, MEDIUM, HIGH, URGENT), estimatedMinutes, startDate, dueDate, dependencies (task IDs), calculateDueDate.",
    "Phase fields: name, description, startDate, dueDate, isOnHold. Dates use YYYY-MM-DD.",
  ].join(" "),
  permission: "project-owner",
  mutating: true,
  requiresConfirmation: true,
  parse(args: string) {
    try {
      return operationsSchema.parse(JSON.parse(args) as unknown);
    } catch {
      throw new AppError(
        "INVALID_PROPOSAL",
        "The Assistant could not validate these changes. Try a more specific request.",
        422,
      );
    }
  },
};

export function isReadTool(name: string): name is keyof typeof READ_TOOLS {
  return Object.hasOwn(READ_TOOLS, name);
}

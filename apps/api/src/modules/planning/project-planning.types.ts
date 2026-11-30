import type { phases, tasks } from "@repo/database";
import type { Priority, ProjectStatus, TaskStatus } from "@repo/shared";

export type TaskRow = typeof tasks.$inferSelect;
export type PhaseRow = typeof phases.$inferSelect;

export interface TaskChange {
  before?: TaskRow;
  after?: TaskRow;
  dependencies?: string[];
  calculateDueDate?: boolean;
}

export interface PhaseChange {
  before?: PhaseRow;
  after: PhaseRow;
}

export interface ProjectDelta {
  tasks: TaskChange[];
  phases: PhaseChange[];
}

interface ReplacementEntity {
  id: string | null;
  ref: string | null;
  description: string | null;
  startDate: string | null;
  dueDate: string | null;
}

interface ReplacementPhase extends ReplacementEntity {
  name: string;
  isOnHold?: boolean;
}

interface ReplacementTask extends ReplacementEntity {
  phaseId: string | null;
  phaseRef: string | null;
  title: string;
  status: TaskStatus;
  priority: Priority;
  estimatedMinutes: number | null;
  dependencies: string[];
}

export interface ProjectReplacement {
  name: string;
  description: string | null;
  status?: ProjectStatus;
  priority?: Priority;
  startDate?: string | null;
  dueDate?: string | null;
  color?: string | null;
  icon?: string | null;
  phases: ReplacementPhase[];
  tasks: ReplacementTask[];
  newMilestones?: { title: string; description: string | null; dueDate: string }[];
}

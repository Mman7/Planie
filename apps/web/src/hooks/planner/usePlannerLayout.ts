import { createContext, useContext } from "react";
import type { CurrentUser } from "@/lib/auth";
import type {
  CreatePhasePayload,
  CreateTaskPayload,
  Project,
  ProjectTab,
  Task,
  UpdatePhasePayload,
  UpdateTaskPayload,
} from "@/lib/planner-types";

interface PlannerContextValue {
  projectTab: ProjectTab;
  project: Project;
  user: CurrentUser | null;
  projects: Project[];
  loading: boolean;
  projectLoadError: string | null;
  resumeProjectId?: string;
  selectProject: (id: string) => void;
  openProject: (id: string, tab?: ProjectTab) => void;
  setProjectTab: (tab: ProjectTab) => void;
  addProject: (name: string, description: string, dueDate?: string) => Promise<string>;
  addTask: (projectId: string, input: CreateTaskPayload) => Promise<void>;
  addPhase: (input: CreatePhasePayload) => Promise<string>;
  toggleTask: (task: Task) => Promise<void>;
  updateProject: (
    nameOrProject: string | Project,
    description?: string,
    dueDate?: string | null,
  ) => Promise<void>;
  removeProject: () => Promise<void>;
  updatePhase: (phaseId: string, input: UpdatePhasePayload) => Promise<void>;
  reorderPhases: (phaseIds: string[]) => Promise<void>;
  removePhase: (phaseId: string) => Promise<void>;
  updateTaskDetails: (task: Task, input: UpdateTaskPayload) => Promise<void>;
  removeTask: (task: Task) => Promise<void>;
  addTaskDependency: (taskId: string, dependsOnTaskId: string) => Promise<void>;
  removeTaskDependency: (taskId: string, dependsOnTaskId: string) => Promise<void>;
  refreshProjects: () => Promise<void>;
}

export const PlannerContext = createContext<PlannerContextValue | null>(null);

export function usePlannerLayout() {
  const context = useContext(PlannerContext);
  if (!context) throw new Error("usePlannerLayout must be used inside PlannerLayout");
  return context;
}

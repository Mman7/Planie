import type { Priority, ProjectStatus, TaskStatus } from "@repo/shared";

export interface AIProjectContext {
  project: {
    name: string;
    description: string | null;
    status: ProjectStatus;
    priority: Priority;
    startDate: string | null;
    dueDate: string | null;
    color?: string | null;
    icon?: string | null;
  };
  phases: {
    id: string;
    name: string;
    description: string | null;
    startDate: string | null;
    dueDate: string | null;
    position?: number;
    isOnHold?: boolean;
  }[];
  tasks: {
    id: string;
    phaseId: string | null;
    title: string;
    description: string | null;
    status: TaskStatus;
    priority: Priority;
    estimatedMinutes: number | null;
    startDate: string | null;
    dueDate: string | null;
    dependencies: string[];
  }[];
}

export function createProjectContext(project: AIProjectContext): AIProjectContext {
  return {
    project: {
      name: project.project.name,
      description: project.project.description,
      status: project.project.status,
      priority: project.project.priority,
      startDate: project.project.startDate,
      dueDate: project.project.dueDate,
      color: project.project.color,
      icon: project.project.icon,
    },
    phases: project.phases.map(
      ({ id, name, description, startDate, dueDate, position, isOnHold }) => ({
        id,
        name,
        description,
        startDate,
        dueDate,
        position,
        isOnHold,
      }),
    ),
    tasks: project.tasks.map(
      ({
        id,
        phaseId,
        title,
        description,
        status,
        priority,
        estimatedMinutes,
        startDate,
        dueDate,
        dependencies,
      }) => ({
        id,
        phaseId,
        title,
        description,
        status,
        priority,
        estimatedMinutes,
        startDate,
        dueDate,
        dependencies,
      }),
    ),
  };
}

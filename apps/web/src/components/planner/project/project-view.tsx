import { useEffect, useMemo, useState } from "react";
import { TaskStatus } from "@repo/shared";
import type { CurrentUser } from "@/lib/auth";
import {
  getAllProjectTasks,
  type CreatePhasePayload,
  type CreateTaskPayload,
  type Project,
  type ProjectTab,
  type Task,
  type UpdatePhasePayload,
  type UpdateTaskPayload,
} from "@/lib/planner-types";
import { CreateTaskDialog } from "./create-task-dialog";
import { ProjectOverview } from "./project-overview";
import { ProjectSettings } from "./project-settings";
import { TaskContent } from "./project-task";
import { TaskDetailsDialog } from "./task-details-dialog";
import { Timeline } from "./project-timeline";
import {
  DEFAULT_BOARD_FILTERS,
  KanbanToolbar,
  ProjectKanban,
  type BoardFilters,
} from "./project-kanban";
import { ProjectHeader, ProjectNavigation } from "./ProjectHeader";
import { ArchivedProjectView } from "./ArchivedProjectView";
import { ArchiveProjectAction } from "./ArchiveProjectAction";
import { ProjectMembers } from "./ProjectMembers";

export function ProjectView({
  project,
  highlightedTaskId: requestedTaskId,
  projects,
  currentUser,
  tab,
  onTabChange,
  onAddTask,
  onToggleTask,
  onAddPhase,
  onUpdateProject,
  onDeleteProject,
  onUpdatePhase,
  onReorderPhases,
  onDeletePhase,
  onUpdateTask,
  onDeleteTask,
  onAddDependency,
  onRemoveDependency,
  onAssistant,
  onRefresh,
}: {
  project: Project;
  highlightedTaskId: string | null;
  projects: Project[];
  currentUser: CurrentUser | null;
  tab: ProjectTab;
  onTabChange: (tab: ProjectTab) => void;
  onAddTask: (projectId: string, input: CreateTaskPayload) => Promise<void>;
  onToggleTask: (task: Task) => Promise<void>;
  onAddPhase: (input: CreatePhasePayload) => Promise<string>;
  onUpdateProject: (name: string, description: string, dueDate: string | null) => Promise<void>;
  onDeleteProject: () => Promise<void>;
  onUpdatePhase: (phaseId: string, input: UpdatePhasePayload) => Promise<void>;
  onReorderPhases: (phaseIds: string[]) => Promise<void>;
  onDeletePhase: (phaseId: string) => Promise<void>;
  onUpdateTask: (task: Task, input: UpdateTaskPayload) => Promise<void>;
  onDeleteTask: (task: Task) => Promise<void>;
  onAddDependency: (taskId: string, dependsOnTaskId: string) => Promise<void>;
  onRemoveDependency: (taskId: string, dependsOnTaskId: string) => Promise<void>;
  onAssistant: () => void;
  onRefresh: () => Promise<void>;
}) {
  const [createTaskContext, setCreateTaskContext] = useState({
    open: false,
    phaseId: null as string | null,
    status: TaskStatus.Todo,
  });
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [highlightedTaskId, setHighlightedTaskId] = useState<string | null>(requestedTaskId);
  const [highlightRequest, setHighlightRequest] = useState(requestedTaskId ? 1 : 0);
  const [boardFilters, setBoardFilters] = useState(DEFAULT_BOARD_FILTERS);
  const allTasks = useMemo(() => getAllProjectTasks(project), [project]);
  const selectedTask = allTasks.find((item) => item.id === selectedTaskId) ?? null;

  useEffect(() => {
    if (requestedTaskId) onTabChange("kanban");
  }, [onTabChange, requestedTaskId]);

  const openCreateTask = (phaseId: string | null, status = TaskStatus.Todo) => {
    setCreateTaskContext({ open: true, phaseId, status });
  };

  const navigateToTask = (taskId: string) => {
    setSelectedTaskId(null);
    setHighlightedTaskId(taskId);
    setHighlightRequest((request) => request + 1);
    setBoardFilters(DEFAULT_BOARD_FILTERS);
    onTabChange("kanban");
  };

  if (project.archived || project.accessRole === "VIEWER")
    return (
      <ArchivedProjectView
        key={project.id}
        project={project}
        onRefresh={onRefresh}
        boardTaskId={requestedTaskId}
        currentUser={currentUser}
      />
    );
  const activeTab = project.accessRole === "EDITOR" && tab === "settings" ? "tasks" : tab;
  return (
    <div
      data-project-board={activeTab === "kanban" ? "" : undefined}
      className="min-w-0 data-project-board:flex data-project-board:min-h-0 data-project-board:flex-1 data-project-board:flex-col"
    >
      <ProjectHeader
        project={project}
        onAssistant={onAssistant}
        onRefresh={onRefresh}
        onDeleteProject={onDeleteProject}
        onAddTask={() => {
          openCreateTask(null);
        }}
      />
      <div className="mb-4 flex min-w-0 shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border pb-1">
        <ProjectNavigation
          tab={activeTab}
          canManageProject={project.accessRole === "OWNER"}
          onTabChange={onTabChange}
          onAddPhase={onAddPhase}
        />
        {activeTab === "kanban" && (
          <KanbanToolbar
            filters={boardFilters}
            phases={project.phases}
            onChange={setBoardFilters}
          />
        )}
      </div>
      <ProjectTabBody
        tab={activeTab}
        boardFilters={boardFilters}
        onTodoOrderChange={(todoOrder) => {
          setBoardFilters((filters) => ({ ...filters, todoOrder }));
        }}
        project={project}
        allTasks={allTasks}
        currentUser={currentUser}
        onUpdateTask={onUpdateTask}
        onRefresh={onRefresh}
        onTabChange={onTabChange}
        highlightedTaskId={highlightedTaskId}
        highlightRequest={highlightRequest}
        onNavigateToTask={navigateToTask}
        onUpdateProject={onUpdateProject}
        onDeleteProject={onDeleteProject}
        onToggleTask={onToggleTask}
        onSelectTask={(task) => {
          setSelectedTaskId(task.id);
        }}
        onDeleteTask={onDeleteTask}
        onAddTaskInPhase={(phaseId) => {
          openCreateTask(phaseId);
        }}
        onUpdatePhase={onUpdatePhase}
        onReorderPhases={onReorderPhases}
        onDeletePhase={onDeletePhase}
        onAddTask={(status) => {
          openCreateTask(null, status);
        }}
      />
      {tab === "settings" && project.accessRole === "OWNER" && (
        <div className="mt-4 max-w-2xl space-y-4">
          <ArchiveProjectAction project={project} onRefresh={onRefresh} />
          <ProjectMembers project={project} onRefresh={onRefresh} />
        </div>
      )}
      <ProjectViewModals
        project={project}
        projects={projects}
        currentUser={currentUser}
        createTaskContext={createTaskContext}
        selectedTask={selectedTask}
        onCloseCreateTask={() => {
          setCreateTaskContext({ open: false, phaseId: null, status: TaskStatus.Todo });
        }}
        onCloseTaskDetails={() => {
          setSelectedTaskId(null);
        }}
        onNavigateToTask={navigateToTask}
        onAddTask={onAddTask}
        onUpdateTask={onUpdateTask}
        onAddDependency={onAddDependency}
        onRemoveDependency={onRemoveDependency}
      />
    </div>
  );
}

function ProjectTabBody({
  tab,
  boardFilters,
  onTodoOrderChange,
  project,
  allTasks,
  currentUser,
  onUpdateTask,
  onRefresh,
  onTabChange,
  highlightedTaskId,
  highlightRequest,
  onNavigateToTask,
  onUpdateProject,
  onDeleteProject,
  onToggleTask,
  onSelectTask,
  onDeleteTask,
  onAddTaskInPhase,
  onUpdatePhase,
  onReorderPhases,
  onDeletePhase,
  onAddTask,
}: {
  tab: ProjectTab;
  boardFilters: BoardFilters;
  onTodoOrderChange: (order: BoardFilters["todoOrder"]) => void;
  project: Project;
  allTasks: Task[];
  currentUser: CurrentUser | null;
  onUpdateTask: (task: Task, input: UpdateTaskPayload) => Promise<void>;
  onRefresh: () => Promise<void>;
  onTabChange: (tab: ProjectTab) => void;
  highlightedTaskId: string | null;
  highlightRequest: number;
  onNavigateToTask: (taskId: string) => void;
  onUpdateProject: (name: string, description: string, dueDate: string | null) => Promise<void>;
  onDeleteProject: () => Promise<void>;
  onToggleTask: (task: Task) => Promise<void>;
  onSelectTask: (task: Task) => void;
  onDeleteTask: (task: Task) => Promise<void>;
  onAddTaskInPhase: (phaseId: string | null) => void;
  onUpdatePhase: (phaseId: string, input: UpdatePhasePayload) => Promise<void>;
  onReorderPhases: (phaseIds: string[]) => Promise<void>;
  onDeletePhase: (phaseId: string) => Promise<void>;
  onAddTask: (status: Task["status"]) => void;
}) {
  if (tab === "overview") {
    return (
      <ProjectOverview
        project={project}
        currentUser={currentUser}
        onNavigateToTask={onNavigateToTask}
        onTasks={() => {
          onTabChange("tasks");
        }}
      />
    );
  }
  if (tab === "timeline") {
    return <Timeline project={project} onUpdateTask={onUpdateTask} />;
  }
  if (tab === "kanban") {
    return (
      <ProjectKanban
        key={project.id}
        filters={boardFilters}
        onTodoOrderChange={onTodoOrderChange}
        project={project}
        tasks={allTasks}
        currentUser={currentUser}
        highlightedTaskId={highlightedTaskId}
        highlightRequest={highlightRequest}
        onSelectTask={onSelectTask}
        onAddTask={onAddTask}
        onUpdateTask={onUpdateTask}
      />
    );
  }
  if (tab === "settings") {
    return (
      <ProjectSettings project={project} onSave={onUpdateProject} onDelete={onDeleteProject} />
    );
  }
  return (
    <TaskContent
      project={project}
      allTasks={allTasks}
      onToggle={onToggleTask}
      onSelectTask={onSelectTask}
      onDelete={onDeleteTask}
      onUpdateTask={onUpdateTask}
      onRefresh={onRefresh}
      onAddTaskInPhase={onAddTaskInPhase}
      onUpdatePhase={onUpdatePhase}
      onReorderPhases={onReorderPhases}
      onDeletePhase={onDeletePhase}
      currentUserId={currentUser?.id}
    />
  );
}

function ProjectViewModals({
  project,
  projects,
  currentUser,
  createTaskContext,
  selectedTask,
  onCloseCreateTask,
  onCloseTaskDetails,
  onAddTask,
  onUpdateTask,
  onAddDependency,
  onRemoveDependency,
  onNavigateToTask,
}: {
  project: Project;
  projects: Project[];
  currentUser: CurrentUser | null;
  createTaskContext: { open: boolean; phaseId: string | null; status: TaskStatus };
  selectedTask: Task | null;
  onCloseCreateTask: () => void;
  onCloseTaskDetails: () => void;
  onAddTask: (projectId: string, input: CreateTaskPayload) => Promise<void>;
  onUpdateTask: (task: Task, input: UpdateTaskPayload) => Promise<void>;
  onAddDependency: (taskId: string, dependsOnTaskId: string) => Promise<void>;
  onRemoveDependency: (taskId: string, dependsOnTaskId: string) => Promise<void>;
  onNavigateToTask: (taskId: string) => void;
}) {
  return (
    <>
      {createTaskContext.open && (
        <CreateTaskDialog
          projects={projects}
          defaultProjectId={project.id}
          defaultPhaseId={createTaskContext.phaseId}
          defaultStatus={createTaskContext.status}
          currentUser={currentUser}
          onClose={onCloseCreateTask}
          onCreate={onAddTask}
        />
      )}
      {selectedTask && (
        <TaskDetailsDialog
          key={selectedTask.id}
          task={selectedTask}
          project={project}
          currentUser={currentUser}
          onClose={onCloseTaskDetails}
          onSave={onUpdateTask}
          onAddDependency={onAddDependency}
          onRemoveDependency={onRemoveDependency}
          onNavigateToTask={onNavigateToTask}
        />
      )}
    </>
  );
}

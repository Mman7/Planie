import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { CurrentUser } from "@/lib/auth";
import { getAllProjectTasks, type Project, type Task } from "@/lib/planner-types";
import { PageHeader } from "../view-common";
import { ArchiveProjectAction } from "./ArchiveProjectAction";
import { ProjectMilestones } from "./ProjectMilestones";
import { Timeline } from "./project-timeline";
import { ProjectMembers } from "./ProjectMembers";
import { TaskComments } from "./TaskComments";
import { TaskLabels } from "./TaskLabels";
import { TaskTimeEntries } from "./TaskTimeEntries";
import { DEFAULT_BOARD_FILTERS, ProjectKanban } from "./project-kanban";

function ReadOnlyTask({ projectId, task }: { projectId: string; task: Task }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="py-2 text-sm">
      <details
        onToggle={(event) => {
          setOpen(event.currentTarget.open);
        }}
      >
        <summary className="cursor-pointer">
          {task.name} · {task.dueDate ?? "Unscheduled"}
        </summary>
        {open && (
          <div className="space-y-2">
            <p className="py-2">{task.description}</p>
            <TaskLabels projectId={projectId} taskId={task.id} readOnly />
            <TaskTimeEntries projectId={projectId} taskId={task.id} readOnly />
            <TaskComments projectId={projectId} taskId={task.id} readOnly />
          </div>
        )}
      </details>
    </li>
  );
}

export function ArchivedProjectView({
  project,
  onRefresh,
  boardTaskId,
  currentUser,
}: {
  project: Project;
  onRefresh: () => Promise<void>;
  boardTaskId: string | null;
  currentUser: CurrentUser | null;
}) {
  const [view, setView] = useState<"tasks" | "timeline" | "board">(boardTaskId ? "board" : "tasks");
  const [filters, setFilters] = useState(DEFAULT_BOARD_FILTERS);
  return (
    <div className="space-y-4">
      <PageHeader
        title={project.name}
        description={project.archived ? "Archived project · Read only" : "Viewer · Read only"}
        action={
          project.archived && project.accessRole === "OWNER" ? (
            <ArchiveProjectAction project={project} onRefresh={onRefresh} />
          ) : undefined
        }
      />
      {project.description && <p className="text-sm">{project.description}</p>}
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          setView(view === "tasks" ? "timeline" : "tasks");
        }}
      >
        {view === "tasks" ? "Show timeline" : "Show tasks"}
      </Button>
      {view === "timeline" && <Timeline project={project} />}
      {view === "board" && (
        <ProjectKanban
          project={project}
          tasks={getAllProjectTasks(project)}
          currentUser={currentUser}
          filters={filters}
          highlightedTaskId={boardTaskId}
          highlightRequest={1}
          onTodoOrderChange={(todoOrder) => {
            setFilters((current) => ({ ...current, todoOrder }));
          }}
        />
      )}
      {view === "tasks" && (
        <section className="rounded-lg border bg-white p-4">
          <h2 className="text-sm font-semibold">Tasks</h2>
          <ul className="divide-y">
            {getAllProjectTasks(project).map((task) => (
              <ReadOnlyTask key={task.id} task={task} projectId={project.id} />
            ))}
          </ul>
        </section>
      )}
      <ProjectMilestones projectId={project.id} readOnly />
      <ProjectMembers project={project} onRefresh={onRefresh} />
    </div>
  );
}

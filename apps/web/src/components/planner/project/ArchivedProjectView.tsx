import { useState } from "react";
import { Button } from "@/components/ui/button";
import { getAllProjectTasks, type Project, type Task } from "@/lib/planner-types";
import { PageHeader } from "../view-common";
import { ArchiveProjectAction } from "./ArchiveProjectAction";
import { ProjectMilestones } from "./ProjectMilestones";
import { Timeline } from "./project-timeline";
import { ProjectMembers } from "./ProjectMembers";
import { TaskComments } from "./TaskComments";
import { TaskLabels } from "./TaskLabels";
import { TaskTimeEntries } from "./TaskTimeEntries";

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
}: {
  project: Project;
  onRefresh: () => Promise<void>;
}) {
  const [timeline, setTimeline] = useState(false);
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
          setTimeline((value) => !value);
        }}
      >
        {timeline ? "Show tasks" : "Show timeline"}
      </Button>
      {timeline ? (
        <Timeline project={project} />
      ) : (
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

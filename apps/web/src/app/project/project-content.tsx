"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ProjectView } from "@/components/planner/project/project-view";
import { usePlannerLayout } from "@/hooks/planner/usePlannerLayout";

export function ProjectContent() {
  return (
    <>
      <Link
        href="/projects"
        className="mb-3 inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded-lg px-2 text-sm font-medium text-muted-foreground hover:bg-white hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back to My Projects
      </Link>
      <ProjectDetails />
    </>
  );
}

function ProjectDetails() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    project,
    projects,
    loading,
    projectLoadError,
    resumeProjectId,
    user,
    projectTab,
    selectProject,
    setProjectTab,
    addTask,
    addPhase,
    toggleTask,
    updateProject,
    removeProject,
    updatePhase,
    reorderPhases,
    removePhase,
    updateTaskDetails,
    removeTask,
    addTaskDependency,
    removeTaskDependency,
    refreshProjects,
  } = usePlannerLayout();
  const projectId = searchParams.get("id");
  const taskId = searchParams.get("task");
  const needsSelection = !projectId && !resumeProjectId;

  useEffect(() => {
    if (projectId) {
      selectProject(projectId);
    }
  }, [projectId, selectProject]);

  useEffect(() => {
    if (needsSelection && user && !loading && !projectLoadError) router.replace("/projects");
  }, [loading, needsSelection, projectLoadError, router, user]);

  if (loading || !user) return <p role="status">Loading project…</p>;
  if (needsSelection)
    return <p role="status">{projectLoadError ?? "Opening your project list…"}</p>;
  if (projectId && projectId !== project.id) {
    if (projects.some(({ id }) => id === projectId)) return <p role="status">Loading project…</p>;
    return <p role="alert">{projectLoadError ?? "This project is unavailable."}</p>;
  }
  return (
    <ProjectView
      key={JSON.stringify([project.id, taskId])}
      project={project}
      highlightedTaskId={taskId}
      projects={projects}
      currentUser={user}
      tab={projectTab}
      onTabChange={setProjectTab}
      onAddTask={addTask}
      onToggleTask={toggleTask}
      onAddPhase={addPhase}
      onUpdateProject={updateProject}
      onDeleteProject={async () => {
        await removeProject();
        router.push("/");
      }}
      onUpdatePhase={updatePhase}
      onReorderPhases={reorderPhases}
      onDeletePhase={removePhase}
      onUpdateTask={updateTaskDetails}
      onDeleteTask={removeTask}
      onAddDependency={addTaskDependency}
      onRemoveDependency={removeTaskDependency}
      onAssistant={() => {
        router.push("/assistant");
      }}
      onRefresh={refreshProjects}
    />
  );
}

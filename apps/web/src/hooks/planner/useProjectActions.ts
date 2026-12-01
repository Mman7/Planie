import type { Dispatch, SetStateAction } from "react";
import {
  createProject,
  deleteProject,
  toProject,
  updateProject as updateProjectApi,
} from "@/lib/api";
import type { Project } from "@/lib/planner-types";

export function useProjectActions(
  project: Project,
  setProjects: Dispatch<SetStateAction<Project[]>>,
  setSelectedProjectId: Dispatch<SetStateAction<string>>,
) {
  const addProject = async (name: string, description: string, dueDate?: string) => {
    const created = await createProject({
      name,
      description: description || undefined,
      dueDate,
    });
    setProjects((current) => [...current, toProject(created)]);
    setSelectedProjectId(created.id);
    return created.id;
  };
  const updateProject = async (
    nameOrProject: string | Project,
    description = "",
    dueDate?: string | null,
  ) => {
    if (!project.id) return;
    const name = typeof nameOrProject === "string" ? nameOrProject : nameOrProject.name;
    const nextDescription =
      typeof nameOrProject === "string" ? description : nameOrProject.description;
    const nextDueDate = typeof nameOrProject === "string" ? dueDate : nameOrProject.dueDate;
    const updated = await updateProjectApi(project.id, {
      name,
      description: nextDescription,
      dueDate: nextDueDate ?? null,
    });
    setProjects((current) =>
      current.map((item) =>
        item.id === project.id
          ? {
              ...item,
              name: updated.name,
              description: updated.description ?? "",
              dueDate: updated.dueDate ?? undefined,
            }
          : item,
      ),
    );
  };
  const removeProject = async () => {
    if (!project.id) return;
    await deleteProject(project.id);
    setProjects((current) => current.filter((item) => item.id !== project.id));
    setSelectedProjectId("");
  };
  return {
    addProject,
    updateProject,
    removeProject,
  };
}

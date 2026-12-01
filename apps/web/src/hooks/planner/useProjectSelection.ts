import { useEffect } from "react";
import { rememberLastProject } from "@/lib/last-project";
import type { Project } from "@/lib/planner-types";

export function useProjectSelection(
  projects: Project[],
  selectedId: string,
  rememberedId: string | null | undefined,
  userId?: string,
) {
  const selected = projects.find((project) => project.id === selectedId);
  useEffect(() => {
    if (userId && selected) rememberLastProject(userId, selected.id);
  }, [selected, userId]);

  const resumeProject = selected ?? projects.find((project) => project.id === rememberedId);
  return { project: resumeProject ?? projects.at(0), resumeProject };
}

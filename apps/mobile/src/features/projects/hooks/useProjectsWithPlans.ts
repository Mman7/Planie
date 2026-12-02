import { useQueries } from "@tanstack/react-query";
import { getProjectPlan, type ApiTask } from "../services/planning";
import type { ProjectRecord } from "../services/projects";

export function useProjectsWithPlans(projects: ProjectRecord[]) {
  const results = useQueries({
    queries: projects.map((project) => ({
      queryKey: ["projects", "plan", project.id],
      queryFn: ({ signal }: { signal: AbortSignal }) => getProjectPlan(project.id, signal),
      meta: { private: true },
    })),
  });

  const planByProject = new Map<string, ApiTask[]>();
  projects.forEach((project, idx) => {
    const data = results[idx]?.data;
    if (data) {
      planByProject.set(project.id, data.tasks);
    }
  });
  return planByProject;
}

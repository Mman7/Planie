import { useEffect, type Dispatch, type SetStateAction } from "react";
import { getProjectPlan, listProjects, toProject } from "@/lib/api";
import type { Project } from "@/lib/planner-types";

export async function fetchAllHydratedProjects(signal?: AbortSignal): Promise<Project[]> {
  const { items } = await listProjects(signal);
  return Promise.all(
    items.map(async (item) => {
      const { phases, tasks, dependencies } = await getProjectPlan(item.id, signal);
      return toProject(item, phases, tasks, dependencies);
    }),
  );
}

export function useProjectLoader(
  enabled: boolean,
  setProjects: Dispatch<SetStateAction<Project[]>>,
  setLoading: Dispatch<SetStateAction<boolean>>,
  setError: Dispatch<SetStateAction<string | null>>,
) {
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const { signal } = controller;
    void fetchAllHydratedProjects(signal)
      .then((hydrated) => {
        if (signal.aborted) return;
        setProjects(hydrated);
      })
      .catch(() => {
        if (!signal.aborted) setError("Could not load projects.");
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
    };
  }, [enabled, setError, setLoading, setProjects]);
}

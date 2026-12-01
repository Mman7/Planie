import { useEffect, useState } from "react";
import { listMembers, type ProjectMember } from "@/lib/collaboration";

const EMPTY: ProjectMember[] = [];

export function useProjectMembers(projectId: string) {
  const [result, setResult] = useState<{
    projectId: string;
    items?: ProjectMember[];
    error?: string;
  }>();
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!projectId) return;
    let active = true;
    void listMembers(projectId).then(
      (items) => {
        if (active) setResult({ projectId, items });
      },
      () => {
        if (active) setResult({ projectId, error: "Unable to load project members" });
      },
    );
    return () => {
      active = false;
    };
  }, [version, projectId]);
  const current = result?.projectId === projectId ? result : undefined;
  return {
    members: current?.items ?? EMPTY,
    error: current?.error,
    refresh: () => {
      setVersion((value) => value + 1);
    },
  };
}

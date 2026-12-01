import { useEffect, useState } from "react";
import { listMilestones, type Milestone } from "@/lib/milestones";

const EMPTY: Milestone[] = [];

interface MilestoneResult {
  projectId: string;
  items?: Milestone[];
  error?: string;
}

export function useMilestones(projectId: string) {
  const [result, setResult] = useState<MilestoneResult>();
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!projectId) return;
    let active = true;
    void listMilestones(projectId).then(
      (items) => {
        if (active) setResult({ projectId, items });
      },
      (error: unknown) => {
        if (active)
          setResult({
            projectId,
            error: error instanceof Error ? error.message : "Unable to load milestones",
          });
      },
    );
    return () => {
      active = false;
    };
  }, [projectId, revision]);
  const current = result?.projectId === projectId ? result : undefined;
  return {
    items: current?.items ?? EMPTY,
    error: current?.error,
    loading: Boolean(projectId) && !current,
    refresh: () => {
      setRevision((value) => value + 1);
    },
  };
}

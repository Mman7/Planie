import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ApiProjectStatus, updateProject } from "@/lib/api";
import type { Project } from "@/lib/planner-types";

export function ArchiveProjectAction({
  project,
  onRefresh,
}: {
  project: Project;
  onRefresh: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const label = project.archived ? "Restore project" : "Archive project";
  async function submit() {
    if (busy) return;
    setBusy(true);
    try {
      const status = project.archived
        ? (project.archivedFromStatus ?? ApiProjectStatus.Planning)
        : ApiProjectStatus.Archived;
      await updateProject(project.id, { status });
      await onRefresh();
      toast.success(project.archived ? "Project restored" : "Project archived");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update project status");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button
      variant="outline"
      disabled={busy}
      onClick={() => {
        void submit();
      }}
    >
      {busy ? "Updating…" : label}
    </Button>
  );
}

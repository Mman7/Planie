"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { usePlannerLayout } from "@/components/planner/planner-layout";
import { acceptInvitation } from "@/lib/collaboration";

export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const { openProject, refreshProjects } = usePlannerLayout();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function accept() {
    setBusy(true);
    setError("");
    try {
      const { projectId } = await acceptInvitation(token);
      await refreshProjects();
      openProject(projectId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to accept invitation");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-3 rounded-lg border bg-white p-5">
      <h1 className="text-lg font-semibold">Project invitation</h1>
      <p className="text-sm">Accept this invitation to join the project.</p>
      <Button
        disabled={busy}
        onClick={() => {
          void accept();
        }}
      >
        Accept invitation
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}

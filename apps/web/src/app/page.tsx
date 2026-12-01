"use client";

import { useRouter } from "next/navigation";
import { DashboardView } from "@/components/planner/dashboard/dashboard-view";
import { Button } from "@/components/ui/button";
import { usePlannerLayout } from "@/hooks/planner/usePlannerLayout";

export default function DashboardPage() {
  const router = useRouter();
  const { projects, user, loading, projectLoadError, refreshProjects } = usePlannerLayout();
  if (projectLoadError && projects.length === 0) {
    return (
      <div className="space-y-2 rounded-xl border bg-white p-5">
        <p role="alert" className="text-sm">
          {projectLoadError}
        </p>
        <Button
          variant="outline"
          onClick={() => {
            void refreshProjects().catch(() => undefined);
          }}
        >
          Retry
        </Button>
      </div>
    );
  }
  return (
    <DashboardView
      onCreate={() => {
        router.push("/create");
      }}
      projects={projects}
      userName={user?.name ?? "there"}
      activityEnabled={Boolean(user)}
      loading={loading}
    />
  );
}

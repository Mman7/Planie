"use client";

import { useRouter } from "next/navigation";
import { usePlannerLayout } from "@/hooks/planner/usePlannerLayout";
import { TemplatesView } from "@/components/planner/templates/TemplatesView";

export default function TemplatesPage() {
  const router = useRouter();
  const { projects, refreshProjects, openProject } = usePlannerLayout();
  return (
    <TemplatesView
      projects={projects}
      onBlank={() => {
        router.push("/create");
      }}
      onCreated={async (id) => {
        await refreshProjects();
        openProject(id);
      }}
    />
  );
}

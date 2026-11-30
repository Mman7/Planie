"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePlannerLayout } from "@/components/planner/planner-layout";
import { ProjectList } from "@/components/planner/projects/ProjectList";
import { PageHeader } from "@/components/planner/view-common";
import { useSettingsStore } from "@/lib/settings";

export default function ProjectsPage() {
  const { projects, loading, projectLoadError, refreshProjects } = usePlannerLayout();
  const [search, setSearch] = useState("");
  const grid = useSettingsStore((state) => state.original?.workspace.defaultProjectView === "GRID");
  const matches = projects.filter((project) =>
    project.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <div className="mx-auto max-w-275">
      <PageHeader
        title="My Projects"
        description="Find your own, shared, and archived projects."
        action={
          <Button render={<Link href="/create" />} nativeButton={false}>
            <Plus /> Create project
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Input
          aria-label="Search projects"
          placeholder="Search projects"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
          }}
          className="w-full max-w-72 bg-white"
        />
        {!loading && (
          <span className="text-xs text-muted-foreground">
            {matches.length} of {projects.length} projects
          </span>
        )}
      </div>
      {projectLoadError ? (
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
      ) : (
        <ProjectList
          projects={matches}
          loading={loading}
          grid={grid}
          empty={search.trim() ? "No projects match your search." : "No projects yet."}
        />
      )}
    </div>
  );
}

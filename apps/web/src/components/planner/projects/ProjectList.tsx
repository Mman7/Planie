import Link from "next/link";
import { Progress } from "@/components/ui/progress";
import type { Project } from "@/lib/planner-types";
import { cn } from "@/lib/utils";

interface ProjectListProps {
  projects: Project[];
  grid?: boolean;
  loading?: boolean;
  empty?: string;
}

export function ProjectList({
  projects,
  grid,
  loading,
  empty = "No projects yet.",
}: ProjectListProps) {
  if (loading || projects.length === 0) {
    return (
      <p
        className="rounded-2xl border border-[#e3ddef] bg-white p-5 text-sm text-[#6b637d]"
        role="status"
      >
        {loading ? "Loading projects…" : empty}
      </p>
    );
  }
  return (
    <ul
      className={
        grid
          ? "grid gap-3 md:grid-cols-2"
          : "divide-y divide-[#eee9f3] overflow-hidden rounded-2xl border border-[#e3ddef] bg-white"
      }
    >
      {projects.map((project) => (
        <li key={project.id} className={cn(grid && "rounded-2xl border border-[#e3ddef] bg-white")}>
          <ProjectLink project={project} />
        </li>
      ))}
    </ul>
  );
}

function ProjectLink({ project }: { project: Project }) {
  return (
    <Link
      href={`/project?id=${encodeURIComponent(project.id)}`}
      className="flex items-center justify-between gap-3 rounded-xl px-3 py-3.5 text-sm hover:bg-[#faf8fe] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:px-5"
    >
      <span className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#ebe4fa] font-medium text-[#563b9e]"
        >
          {project.name.charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-medium">{project.name}</span>
          <span className="block truncate text-xs text-[#6b637d]">
            {project.status} · {project.edited}
          </span>
        </span>
      </span>
      <div className="flex shrink-0 items-center gap-2 text-xs tabular-nums text-[#6b637d] sm:gap-4">
        <Progress
          value={project.progress}
          aria-label={`${project.name} progress`}
          className="w-12 sm:w-24 lg:w-36 [&_[data-slot=progress-track]]:h-1.5 [&_[data-slot=progress-track]]:bg-[#ebe6f1]"
        />
        <span className="w-8 text-right">{project.progress}%</span>
      </div>
    </Link>
  );
}

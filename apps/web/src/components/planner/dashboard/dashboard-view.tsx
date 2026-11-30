import Link from "next/link";
import { startTransition, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { format, parseISO } from "date-fns";
import { TaskStatus } from "@repo/shared";
import { Button } from "@/components/ui/button";
import { getAllProjectTasks, type Project } from "@/lib/planner-types";
import { useSettingsStore } from "@/lib/settings";
import { PageHeader, SectionTitle, cn } from "../view-common";
import { ProjectList } from "../projects/ProjectList";
import { RecentActivity } from "./RecentActivity";

const RECENT_PROJECT_LIMIT = 5;

interface DashboardProps {
  onCreate: () => void;
  projects: Project[];
  userName: string;
  loading: boolean;
}

export function DashboardView({ onCreate, projects, userName, loading }: DashboardProps) {
  const [today, setToday] = useState<string | null>(null);
  const description = useSettingsStore(
    (state) => state.original?.workspace.description ?? "Pick up where you left off.",
  );

  useEffect(() => {
    startTransition(() => {
      setToday(format(new Date(), "yyyy-MM-dd"));
    });
  }, []);

  return (
    <div className="mx-auto max-w-275">
      <PageHeader
        title={`Good morning, ${userName}`}
        description={description}
        action={
          <Button onClick={onCreate} className="h-10 rounded-xl px-4">
            <Plus /> Create project
          </Button>
        }
      />
      <DashboardStats projects={projects} today={today} />
      <section aria-label="Recent projects" className="mb-7">
        <div className="mb-2 flex items-baseline justify-between gap-4">
          <h2 className="text-sm font-semibold">Recent projects</h2>
          <Link
            href="/projects"
            className="rounded text-sm font-medium text-primary hover:underline"
          >
            View all projects
          </Link>
        </div>
        <ProjectList projects={projects.slice(0, RECENT_PROJECT_LIMIT)} loading={loading} />
      </section>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
        <UpcomingTasks projects={projects} today={today} />
        <RecentActivity />
      </div>
    </div>
  );
}

function DashboardStats({ projects, today }: { projects: Project[]; today: string | null }) {
  const activeProjects = projects.filter((project) => !project.archived);
  const tasks = activeProjects
    .flatMap(getAllProjectTasks)
    .filter((task) => task.status !== TaskStatus.Cancelled);
  const completed = tasks.filter((task) => task.status === TaskStatus.Completed).length;
  const overdue = today
    ? tasks.filter(
        (task) => task.status !== TaskStatus.Completed && task.dueDate && task.dueDate < today,
      ).length
    : null;
  const stats = [
    { label: "Active projects", value: activeProjects.length },
    { label: "Active tasks", value: tasks.length - completed },
    { label: "Completed tasks", value: completed },
    { label: "Overdue tasks", value: overdue, urgent: overdue !== null && overdue > 0 },
  ];
  return (
    <dl className="mb-7 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-[#e3ddef] bg-[#e3ddef] lg:grid-cols-4">
      {stats.map(({ label, value, urgent }) => (
        <div key={label} className="bg-white px-4 py-4 sm:px-5">
          <dt className="text-xs text-[#6b637d]">{label}</dt>
          <dd className={cn("mt-1 text-2xl font-semibold tabular-nums", urgent && "text-red-700")}>
            {value ?? "—"}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function UpcomingTasks({ projects, today }: { projects: Project[]; today: string | null }) {
  const upcoming = projects
    .filter((project) => !project.archived)
    .flatMap((project) =>
      getAllProjectTasks(project).map((task) => ({ task, projectName: project.name })),
    )
    .flatMap(({ task, projectName }) =>
      today && task.dueDate && task.dueDate >= today
        ? [{ task, projectName, due: task.dueDate }]
        : [],
    )
    .filter(
      ({ task }) => task.status !== TaskStatus.Cancelled && task.status !== TaskStatus.Completed,
    )
    .sort((a, b) => a.due.localeCompare(b.due))
    .slice(0, 4);
  return (
    <section>
      <SectionTitle>Upcoming tasks</SectionTitle>
      <div className="divide-y divide-[#eee9f3] overflow-hidden rounded-2xl border border-[#e3ddef] bg-white">
        {upcoming.map(({ task, projectName, due }) => (
          <Link
            key={task.id}
            href={`/project?id=${encodeURIComponent(task.projectId)}&task=${encodeURIComponent(task.id)}`}
            className="flex items-center justify-between gap-3 px-4 py-3.5 text-sm hover:bg-[#faf8fe]"
          >
            <span className="min-w-0">
              <span className="block truncate font-medium">{task.name}</span>
              <span className="block truncate text-xs text-[#6b637d]">{projectName}</span>
            </span>
            <time dateTime={due} className="shrink-0 text-xs text-[#6b637d]">
              {format(parseISO(due), "MMM d")}
            </time>
          </Link>
        ))}
        {upcoming.length === 0 && (
          <p className="px-4 py-5 text-sm text-[#6b637d]">
            {today ? "No upcoming tasks." : "Loading upcoming tasks…"}
          </p>
        )}
      </div>
    </section>
  );
}

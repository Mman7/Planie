import { ArrowRight } from "lucide-react";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { TaskStatus } from "@repo/shared";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { CurrentUser } from "@/lib/auth";
import { getAllProjectTasks, type Project, type Task } from "@/lib/planner-types";
import { useClientToday } from "@/hooks/useClientToday";
import { cn } from "../view-common";
import { ProjectMilestones } from "./ProjectMilestones";
import { ProjectMembers } from "./ProjectMembers";

export function formatProjectDate(value?: string | null): string {
  if (!value) {
    return "Not set";
  }
  let date = new Date(value);
  if (isNaN(date.getTime()) || /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    date = new Date(value.includes("T") ? value : `${value}T00:00:00`);
  }
  if (isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getTaskMemberName(task: Task, currentUser?: CurrentUser | null): string | null {
  const assignee = task.assignee.trim();
  if (assignee) {
    return assignee;
  }
  if (!task.assigneeId) {
    return null;
  }
  if (task.assigneeId === currentUser?.id) {
    return currentUser.name ? currentUser.name : "You";
  }
  return "Assigned";
}

export function getTeamMembers(project: Project, currentUser?: CurrentUser | null): string {
  const tasks = getAllProjectTasks(project);
  const members = new Set<string>();

  for (const task of tasks) {
    const member = getTaskMemberName(task, currentUser);
    if (member) {
      members.add(member);
    }
  }

  if (members.size > 0) {
    return Array.from(members).join(", ");
  }

  return currentUser?.name ?? "Unassigned";
}

type ScheduledTask = Task & { dueDate: string };

function isOpenScheduledTask(task: Task): task is ScheduledTask {
  return (
    Boolean(task.dueDate) &&
    task.status !== TaskStatus.Completed &&
    task.status !== TaskStatus.Cancelled
  );
}

function getProjectDeadlines(tasks: Task[], today: string | null) {
  if (!today) return { overdueTasks: [], nextDueTask: undefined };
  const scheduled = tasks
    .filter(isOpenScheduledTask)
    .sort((left, right) => left.dueDate.localeCompare(right.dueDate));
  return {
    overdueTasks: scheduled.filter(({ dueDate }) => dueDate < today),
    nextDueTask: scheduled.find(({ dueDate }) => dueDate >= today),
  };
}

export function ProjectOverview({
  project,
  onTasks,
  onNavigateToTask,
  currentUser,
}: {
  project: Project;
  onTasks: () => void;
  onNavigateToTask: (taskId: string) => void;
  currentUser?: CurrentUser | null;
}) {
  const phaseStartDates = project.phases
    .map((phase) => phase.startDate)
    .filter((date): date is string => Boolean(date))
    .sort();
  const phaseEndDates = project.phases
    .map((phase) => phase.dueDate)
    .filter((date): date is string => Boolean(date))
    .sort();

  const startDate = project.startDate ?? phaseStartDates[0];
  const targetDate = project.dueDate ?? phaseEndDates[phaseEndDates.length - 1];

  const startDateFormatted = formatProjectDate(startDate);
  const targetDateFormatted = formatProjectDate(targetDate);
  const teamMembers = getTeamMembers(project, currentUser);

  return (
    <div className="grid gap-5 md:grid-cols-[1.3fr_1fr]">
      <ProjectHealth project={project} onTasks={onTasks} onNavigateToTask={onNavigateToTask} />
      <div className="self-start rounded-lg border border-[#e2e4ec] bg-white p-5">
        <p className="text-sm font-semibold">Project details</p>
        <div className="mt-4 space-y-3 text-sm">
          <div className="flex justify-between">
            <span className="text-[#77788a]">Start date</span>
            <span>{startDateFormatted}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#77788a]">Target date</span>
            <span>{targetDateFormatted}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="shrink-0 text-[#77788a]">Team</span>
            <span className="truncate text-right" title={teamMembers}>
              {teamMembers}
            </span>
          </div>
        </div>
      </div>
      {project.id && <ProjectMilestones key={project.id} projectId={project.id} />}
      {project.id && <ProjectMembers project={project} />}
    </div>
  );
}

function ProjectHealth({
  project,
  onTasks,
  onNavigateToTask,
}: {
  project: Project;
  onTasks: () => void;
  onNavigateToTask: (taskId: string) => void;
}) {
  const tasks = getAllProjectTasks(project).filter((task) => task.status !== TaskStatus.Cancelled);
  const completed = tasks.filter((task) => task.status === TaskStatus.Completed).length;
  const active = tasks.filter((task) => task.status === TaskStatus.InProgress).length;
  const today = useClientToday();
  const { overdueTasks, nextDueTask } = getProjectDeadlines(tasks, today);
  const needsAttention = overdueTasks.length > 0;

  return (
    <section
      aria-labelledby="project-health-heading"
      className="flex min-w-0 flex-col rounded-2xl border border-border bg-card p-5 sm:min-h-[32rem] sm:p-7"
    >
      <div className="flex min-h-6 flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <h2 id="project-health-heading" className="text-sm font-medium text-muted-foreground">
          Project health
        </h2>
        {today && <ProjectHealthStatus needsAttention={needsAttention} />}
      </div>

      <Progress
        value={project.progress}
        aria-label="Task completion"
        className="mt-3.5 [&_[data-slot=progress-track]]:h-1.5 [&_[data-slot=progress-indicator]]:rounded-full"
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm text-muted-foreground">
        <span>
          {completed} of {tasks.length} tasks done
        </span>
        {nextDueTask && (
          <span>
            Next due{" "}
            <time dateTime={nextDueTask.dueDate}>
              {format(parseISO(nextDueTask.dueDate), "d MMM")}
            </time>
          </span>
        )}
      </div>

      <dl className="mt-6 grid max-w-72 grid-cols-3 gap-3 sm:mt-7">
        <HealthMetric
          label="Overdue"
          value={today ? String(overdueTasks.length) : "—"}
          warning={needsAttention}
        />
        <HealthMetric label="In progress" value={String(active)} />
        <HealthMetric label="Remaining" value={String(tasks.length - completed)} />
      </dl>

      {today && (
        <OverdueTaskList tasks={overdueTasks} today={today} onNavigateToTask={onNavigateToTask} />
      )}

      <div className="mt-auto pt-6">
        <Button variant="link" size="xl" className="-ml-2 px-2" onClick={onTasks}>
          View all tasks <ArrowRight aria-hidden="true" className="size-3.5" />
        </Button>
      </div>
    </section>
  );
}

function ProjectHealthStatus({ needsAttention }: { needsAttention: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium leading-none",
        needsAttention
          ? "bg-amber-100/75 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200"
          : "bg-emerald-100/75 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
      )}
    >
      <span
        aria-hidden="true"
        className={cn("size-1.5 rounded-full", needsAttention ? "bg-amber-600" : "bg-emerald-600")}
      />
      {needsAttention ? "Needs attention" : "On track"}
    </span>
  );
}

function OverdueTaskList({
  tasks,
  today,
  onNavigateToTask,
}: {
  tasks: ScheduledTask[];
  today: string;
  onNavigateToTask: (taskId: string) => void;
}) {
  const referenceDate = parseISO(today);

  return (
    <div className="mt-6 sm:mt-7">
      <h3 className="text-sm font-semibold">Overdue</h3>
      {tasks.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">No overdue tasks.</p>
      ) : (
        <ul className="mt-2 divide-y divide-border border-t border-border">
          {tasks.map((task) => (
            <li key={task.id}>
              <button
                type="button"
                onClick={() => {
                  onNavigateToTask(task.id);
                }}
                className="group grid min-h-12 w-full grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 rounded-sm py-3 text-left text-sm hover:bg-accent/50 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-ring"
              >
                <span className="min-w-0 wrap-break-word group-hover:text-primary">
                  {task.name}
                </span>
                <time
                  dateTime={task.dueDate}
                  title={formatProjectDate(task.dueDate)}
                  className="text-right text-xs whitespace-nowrap text-destructive tabular-nums"
                >
                  {formatDaysLate(referenceDate, task.dueDate)}
                </time>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function formatDaysLate(today: Date, dueDate: string) {
  const days = differenceInCalendarDays(today, parseISO(dueDate));
  return days === 1 ? "1 day late" : `${String(days)} days late`;
}

function HealthMetric({
  label,
  value,
  warning,
}: {
  label: string;
  value: string;
  warning?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="order-2 text-xs text-muted-foreground sm:text-sm">{label}</dt>
      <dd
        className={cn(
          "order-1 text-3xl leading-none font-semibold tracking-tight tabular-nums sm:text-[34px]",
          warning && "text-destructive",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

import { ProjectStatus, TaskStatus } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { ScreenContainer } from "@/components/layout/ScreenContainer";
import { Button } from "@/components/ui/Button";
import { ScreenState } from "@/components/ui/ScreenState";
import { cn } from "@/lib/utils";
import { useSession } from "@/features/auth/hooks/useSession";
import { useProjectsWithPlans } from "@/features/projects/hooks/useProjectsWithPlans";
import { ProjectRowsCard } from "@/features/projects/components/list/ProjectListCard";
import type { ApiTask } from "@/features/projects/services/planning";
import { listProjects, type ProjectRecord } from "@/features/projects/services/projects";

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function formatShortDate(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function MetricsGrid({
  activeProjects,
  activeTasks,
  completedTasks,
  overdueTasks,
}: {
  activeProjects: number;
  activeTasks: number;
  completedTasks: number;
  overdueTasks: number;
}) {
  return (
    <View className="overflow-hidden rounded-[14px] border border-border bg-card">
      <View className="flex-row">
        <View className="flex-1 gap-1.5 border-r border-border p-4">
          <Text className="text-[13px] text-muted-foreground">Active projects</Text>
          <Text className="text-2xl font-semibold text-foreground">{String(activeProjects)}</Text>
        </View>
        <View className="flex-1 gap-1.5 p-4">
          <Text className="text-[13px] text-muted-foreground">Active tasks</Text>
          <Text className="text-2xl font-semibold text-foreground">{String(activeTasks)}</Text>
        </View>
      </View>
      <View className="flex-row border-t border-border">
        <View className="flex-1 gap-1.5 border-r border-border p-4">
          <Text className="text-[13px] text-muted-foreground">Completed</Text>
          <Text className="text-2xl font-semibold text-foreground">{String(completedTasks)}</Text>
        </View>
        <View className="flex-1 gap-1.5 p-4">
          <Text className="text-[13px] text-muted-foreground">Overdue</Text>
          <Text
            className={cn(
              "text-2xl font-semibold text-foreground",
              overdueTasks > 0 && "text-destructive",
            )}
          >
            {String(overdueTasks)}
          </Text>
        </View>
      </View>
    </View>
  );
}

function UpcomingTasksCard({ items }: { items: { task: ApiTask; projectName: string }[] }) {
  const router = useRouter();
  if (items.length === 0) {
    return <ScreenState message="No upcoming tasks." />;
  }
  return (
    <View className="overflow-hidden rounded-[14px] border border-border bg-card">
      {items.map(({ task, projectName }, index) => (
        <Pressable
          key={task.id}
          className={cn(
            "flex-row items-center justify-between gap-3 px-4 py-[13px]",
            index > 0 && "border-t border-border",
          )}
          onPress={() => {
            router.push({
              pathname: "/projects/[projectId]/tasks/[taskId]",
              params: { projectId: task.projectId, taskId: task.id },
            });
          }}
        >
          <View className="flex-1 gap-[3px]">
            <Text className="text-[15px] font-medium text-foreground" numberOfLines={1}>
              {task.title}
            </Text>
            <Text className="text-[13px] text-muted-foreground" numberOfLines={1}>
              {projectName}
            </Text>
          </View>
          <Text className="text-[13px] text-muted-foreground">{formatShortDate(task.dueDate)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function computeWorkspaceStats(projects: ProjectRecord[], planByProject: Map<string, ApiTask[]>) {
  const today = new Date().toISOString().slice(0, 10);
  const allTasks = projects.flatMap((project) =>
    (planByProject.get(project.id) ?? []).map((task) => ({ task, projectName: project.name })),
  );
  const completedTasks = allTasks.filter(
    (item) => item.task.status === TaskStatus.Completed,
  ).length;
  const openItems = allTasks.filter((item) => item.task.status !== TaskStatus.Completed);
  const overdueTasks = openItems.filter((item) =>
    Boolean(item.task.dueDate && item.task.dueDate < today),
  ).length;
  const upcoming = openItems
    .filter((item) => Boolean(item.task.dueDate))
    .sort((a, b) => (a.task.dueDate ?? "").localeCompare(b.task.dueDate ?? ""))
    .slice(0, 5);

  return {
    activeProjects: projects.filter((p) => p.status !== ProjectStatus.Archived).length,
    activeTasks: openItems.length,
    completedTasks,
    overdueTasks,
    upcoming,
  };
}

export function DashboardScreen() {
  const router = useRouter();
  const session = useSession();
  const userName = session.data?.user.name ?? "there";

  const projects = useQuery({
    queryKey: ["projects", "dashboard"],
    queryFn: ({ signal }) => listProjects(1, signal),
    meta: { private: true },
  });

  const projectItems = projects.data?.items ?? [];
  const planByProject = useProjectsWithPlans(projectItems);
  const stats = computeWorkspaceStats(projectItems, planByProject);

  return (
    <ScreenContainer title={`${getGreeting()}, ${userName}`} subtitle="Pick up where you left off.">
      <Button
        title="+ Create project"
        onPress={() => {
          router.push("/projects/create");
        }}
      />
      <MetricsGrid
        activeProjects={stats.activeProjects}
        activeTasks={stats.activeTasks}
        completedTasks={stats.completedTasks}
        overdueTasks={stats.overdueTasks}
      />

      <Text className="mt-1 text-[17px] font-bold text-foreground">Recent projects</Text>
      {projects.isPending ? <ScreenState message="Loading projects…" loading /> : null}
      {projects.isError ? (
        <ScreenState
          message={projects.error.message}
          error
          onRetry={() => {
            void projects.refetch();
          }}
        />
      ) : null}
      {projects.isSuccess && projectItems.length === 0 ? (
        <ScreenState message="No projects yet." />
      ) : null}
      <ProjectRowsCard projects={projectItems.slice(0, 4)} planByProject={planByProject} />

      <Text className="mt-1 text-[17px] font-bold text-foreground">Upcoming tasks</Text>
      <UpcomingTasksCard items={stats.upcoming} />
    </ScreenContainer>
  );
}

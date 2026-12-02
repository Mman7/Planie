import { calculateProjectProgress } from "@repo/shared";
import { useRouter } from "expo-router";
import { Pressable, Text, View, type DimensionValue } from "react-native";
import { cn } from "@/lib/utils";
import type { ApiTask } from "../../services/planning";
import type { ProjectRecord } from "../../services/projects";

export function ProjectRowsCard({
  projects,
  planByProject,
}: {
  projects: ProjectRecord[];
  planByProject: Map<string, ApiTask[]>;
}) {
  const router = useRouter();
  if (projects.length === 0) return null;

  return (
    <View className="overflow-hidden rounded-[14px] border border-border bg-card">
      {projects.map((project, index) => {
        const tasks = planByProject.get(project.id) ?? [];
        const progress = calculateProjectProgress(
          tasks.map((t) => ({
            id: t.id,
            projectId: t.projectId,
            phaseId: t.phaseId,
            status: t.status,
            startDate: t.startDate,
            dueDate: t.dueDate,
          })),
        );
        const width = `${String(progress)}%` as DimensionValue;
        const initial = (project.name.trim().charAt(0) || "P").toUpperCase();

        return (
          <Pressable
            key={project.id}
            className={cn(
              "flex-row items-center gap-3 px-4 py-3.5",
              index > 0 && "border-t border-border",
            )}
            onPress={() => {
              router.push({
                pathname: "/projects/[projectId]",
                params: { projectId: project.id },
              });
            }}
          >
            <View className="h-9 w-9 items-center justify-center rounded-[10px] bg-secondary">
              <Text className="text-[15px] font-bold text-primary">{initial}</Text>
            </View>
            <View className="flex-1 gap-2">
              <Text className="text-[15px] font-medium text-foreground" numberOfLines={1}>
                {project.name}
              </Text>
              <View className="h-[5px] overflow-hidden rounded-full bg-muted">
                <View className="h-full rounded-full bg-primary" style={{ width }} />
              </View>
            </View>
            <Text className="min-w-[34px] text-right text-[13px] font-medium text-muted-foreground">
              {`${String(progress)}%`}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

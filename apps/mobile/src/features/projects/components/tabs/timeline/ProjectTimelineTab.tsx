import { TaskStatus } from "@repo/shared";
import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { Badge, BadgeTone } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import type { ApiPhase, ApiTask } from "../../../services/planning";

export function ProjectTimelineTab({
  projectId,
  phases,
  tasks,
}: {
  projectId: string;
  phases: ApiPhase[];
  tasks: ApiTask[];
}) {
  const router = useRouter();
  const scheduledTasks = [...tasks]
    .filter((t) => Boolean(t.startDate ?? t.dueDate))
    .sort((a, b) => (a.dueDate ?? a.startDate ?? "").localeCompare(b.dueDate ?? b.startDate ?? ""));

  const sortedPhases = [...phases].sort((a, b) => a.position - b.position);

  return (
    <View className="gap-4">
      <Card>
        <Text className="text-lg font-semibold text-foreground">Phases Schedule</Text>
        {sortedPhases.length === 0 ? (
          <Text className="text-[13px] text-muted-foreground">No phases defined.</Text>
        ) : (
          sortedPhases.map((phase) => (
            <View key={phase.id} className="gap-1 border-t border-border py-2">
              <Text className="flex-1 text-[15px] font-semibold text-foreground">{phase.name}</Text>
              <Text className="text-[13px] text-muted-foreground">
                {phase.startDate || phase.dueDate || phase.endDate
                  ? `${phase.startDate ?? "—"} → ${phase.dueDate ?? phase.endDate ?? "—"}`
                  : "Unscheduled"}
              </Text>
            </View>
          ))
        )}
      </Card>

      <Card>
        <Text className="text-lg font-semibold text-foreground">Task Timeline</Text>
        {scheduledTasks.length === 0 ? (
          <Text className="text-[13px] text-muted-foreground">
            No tasks with start or due dates yet.
          </Text>
        ) : (
          scheduledTasks.map((task) => (
            <Pressable
              key={task.id}
              className="gap-1 border-t border-border py-2"
              onPress={() => {
                router.push({
                  pathname: "/projects/[projectId]/tasks/[taskId]",
                  params: { projectId, taskId: task.id },
                });
              }}
            >
              <View className="flex-row items-center justify-between gap-2">
                <Text
                  className="flex-1 text-[15px] font-semibold text-foreground"
                  numberOfLines={1}
                >
                  {task.title}
                </Text>
                <Badge
                  label={task.status.replace(/_/g, " ")}
                  tone={
                    task.status === TaskStatus.Completed ? BadgeTone.Success : BadgeTone.Primary
                  }
                />
              </View>
              <Text className="text-[13px] text-muted-foreground">
                {`${task.startDate ?? "—"} → ${task.dueDate ?? "—"}`}
              </Text>
            </Pressable>
          ))
        )}
      </Card>
    </View>
  );
}

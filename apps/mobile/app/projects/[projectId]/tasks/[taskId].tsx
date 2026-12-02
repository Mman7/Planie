import { Stack, useLocalSearchParams } from "expo-router";
import { TaskDetailScreen } from "@/features/projects/components/tabs/tasks/detail/TaskDetailScreen";

export default function TaskDetailRoute() {
  const { projectId, taskId } = useLocalSearchParams<{ projectId?: string; taskId?: string }>();
  return (
    <>
      <Stack.Screen options={{ title: "Task Details" }} />
      <TaskDetailScreen
        projectId={typeof projectId === "string" ? projectId : undefined}
        taskId={typeof taskId === "string" ? taskId : undefined}
      />
    </>
  );
}

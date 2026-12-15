import { TaskStatus } from "@repo/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert } from "react-native";
import { createTask, deletePhase, updateTask } from "../services/planning";

export function usePlanTabMutations(projectId: string) {
  const queryClient = useQueryClient();
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["projects", "plan", projectId] });
  };

  const removePhase = useMutation({
    mutationFn: (phaseId: string) => deletePhase(projectId, phaseId),
    onSuccess: invalidate,
    onError: (err) => {
      Alert.alert("Could not delete phase", err.message);
    },
  });

  const toggleTaskStatus = useMutation({
    mutationFn: ({ taskId, completed }: { taskId: string; completed: boolean }) =>
      updateTask(projectId, taskId, {
        status: completed ? TaskStatus.Completed : TaskStatus.Todo,
      }),
    onSuccess: invalidate,
    onError: (err) => {
      Alert.alert("Could not update task", err.message);
    },
  });

  const quickCreateTask = useMutation({
    mutationFn: ({ title, phaseId }: { title: string; phaseId: string | null }) =>
      createTask(projectId, { title, phaseId }),
    onSuccess: invalidate,
    onError: (err) => {
      Alert.alert("Could not create task", err.message);
    },
  });

  return { removePhase, toggleTaskStatus, quickCreateTask };
}

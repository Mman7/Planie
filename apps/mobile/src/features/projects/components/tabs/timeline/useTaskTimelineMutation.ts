import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert } from "react-native";
import { updateTask, type ProjectPlan } from "../../../services/planning";

export type TaskDateChange = {
  taskId: string;
  startDate: string;
  dueDate: string;
};

type MutationContext = { previous: ProjectPlan | undefined };

export function useTaskTimelineMutation(projectId: string) {
  const queryClient = useQueryClient();
  const queryKey = ["projects", "plan", projectId];

  return useMutation<unknown, Error, TaskDateChange, MutationContext>({
    mutationFn: ({ taskId, startDate, dueDate }) =>
      updateTask(projectId, taskId, { startDate, dueDate }),
    onMutate: async (change) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<ProjectPlan>(queryKey);
      if (previous) {
        queryClient.setQueryData<ProjectPlan>(queryKey, {
          ...previous,
          tasks: previous.tasks.map((task) =>
            task.id === change.taskId
              ? { ...task, startDate: change.startDate, dueDate: change.dueDate }
              : task,
          ),
        });
      }
      return { previous };
    },
    onError: (error, _change, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
      Alert.alert("Could not update schedule", error.message);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey });
    },
  });
}

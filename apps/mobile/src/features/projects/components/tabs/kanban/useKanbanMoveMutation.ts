import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert } from "react-native";
import type { TaskStatus } from "@repo/shared";
import { updateTask, type ApiTask, type ProjectPlan } from "../../../services/planning";

export interface KanbanMoveVariables {
  taskId: string;
  nextStatus: TaskStatus;
  position: number;
}

export function useKanbanMoveMutation(projectId: string, tasks: ApiTask[]) {
  const queryClient = useQueryClient();

  return useMutation<ApiTask[], Error, KanbanMoveVariables, { previous: ProjectPlan | undefined }>({
    mutationFn: ({ taskId, nextStatus, position }) => {
      const dragged = tasks.find((task) => task.id === taskId);
      if (!dragged) return Promise.resolve([]);

      const destinationTasks = tasks
        .filter((task) => task.status === nextStatus && task.id !== taskId)
        .sort((left, right) => left.position - right.position);
      destinationTasks.splice(Math.max(0, position), 0, dragged);

      const updates = destinationTasks.map((task, index) =>
        updateTask(projectId, task.id, {
          status: task.id === taskId ? nextStatus : task.status,
          position: index,
        }),
      );

      if (dragged.status !== nextStatus) {
        const sourceTasks = tasks
          .filter((task) => task.status === dragged.status && task.id !== taskId)
          .sort((left, right) => left.position - right.position);
        updates.push(
          ...sourceTasks.map((task, index) => updateTask(projectId, task.id, { position: index })),
        );
      }

      return Promise.all(updates);
    },
    onMutate: async ({ taskId, nextStatus, position }) => {
      const queryKey = ["projects", "plan", projectId];
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<ProjectPlan>(queryKey);
      queryClient.setQueryData<ProjectPlan>(queryKey, (current) => {
        if (!current) return current;
        const dragged = current.tasks.find((task) => task.id === taskId);
        if (!dragged) return current;

        const destinationTasks = current.tasks
          .filter((task) => task.status === nextStatus && task.id !== taskId)
          .sort((left, right) => left.position - right.position);
        destinationTasks.splice(Math.max(0, position), 0, dragged);

        const positionById = new Map<string, number>();
        destinationTasks.forEach((task, index) => positionById.set(task.id, index));

        if (dragged.status !== nextStatus) {
          current.tasks
            .filter((task) => task.status === dragged.status && task.id !== taskId)
            .sort((left, right) => left.position - right.position)
            .forEach((task, index) => positionById.set(task.id, index));
        }

        return {
          ...current,
          tasks: current.tasks.map((task) => {
            if (task.id === taskId) return { ...task, status: nextStatus, position };
            const nextPosition = positionById.get(task.id);
            return nextPosition === undefined ? task : { ...task, position: nextPosition };
          }),
        };
      });
      return { previous };
    },
    onError: (error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["projects", "plan", projectId], context.previous);
      }
      Alert.alert("Could not move task", error.message);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["projects", "plan", projectId] });
    },
  });
}

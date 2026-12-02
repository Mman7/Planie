import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert } from "react-native";
import { reorderPhases, reorderTasks, type ProjectPlan } from "../services/planning";
import { applyPlanChange, type PlanReorderChange } from "../task-ordering";

// Persists a reorder once the user releases a drag; the cache is updated optimistically and rolled back on failure
export function usePlanReorder(projectId: string) {
  const queryClient = useQueryClient();
  const queryKey = ["projects", "plan", projectId];

  return useMutation<unknown, Error, PlanReorderChange, { previous: ProjectPlan | undefined }>({
    mutationFn: (change) =>
      change.type === "phases"
        ? reorderPhases(projectId, change.phaseIds)
        : reorderTasks(projectId, change.groups),
    onMutate: async (change) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<ProjectPlan>(queryKey);
      if (previous)
        queryClient.setQueryData<ProjectPlan>(queryKey, applyPlanChange(previous, change));
      return { previous };
    },
    onError: (err, _change, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
      Alert.alert("Could not save order", err.message);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey });
    },
  });
}

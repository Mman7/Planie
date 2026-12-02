import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert } from "react-native";
import { deletePhase } from "../services/planning";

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

  return { removePhase };
}

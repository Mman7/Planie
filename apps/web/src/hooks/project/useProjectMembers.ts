import { useQuery, useQueryClient } from "@tanstack/react-query";
import { listMembers, type ProjectMember } from "@/lib/collaboration";
import { queryKeys } from "@/lib/query-keys";

const EMPTY: ProjectMember[] = [];

export function useProjectMembers(projectId: string) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.projectMembers(projectId),
    queryFn: () => listMembers(projectId),
    enabled: Boolean(projectId),
  });

  return {
    members: query.data ?? EMPTY,
    error: query.isError ? "Unable to load project members" : undefined,
    refresh: () => {
      void client.invalidateQueries({ queryKey: queryKeys.projectMembers(projectId) });
    },
  };
}

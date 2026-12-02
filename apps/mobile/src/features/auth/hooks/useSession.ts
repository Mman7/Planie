import { useQuery } from "@tanstack/react-query";
import { sessionKey } from "@/lib/query/query-client";
import { restoreSession } from "../services/session";

export function useSession() {
  return useQuery({
    queryKey: sessionKey,
    queryFn: ({ signal }) => restoreSession(signal),
    staleTime: 0,
    retry: false,
  });
}

import { QueryCache, QueryClient } from "@tanstack/react-query";
import { ApiError } from "../api/client";
import { getMobileAuth } from "../auth/client";

export const sessionKey = ["auth", "session"] as const;

const privateQueries = {
  predicate: (query: { meta?: Record<string, unknown> }) => query.meta?.private === true,
};

async function settleSessionEnd(finishSession: () => Promise<unknown>) {
  await queryClient.cancelQueries({ queryKey: sessionKey });
  await queryClient.cancelQueries(privateQueries);
  try {
    await finishSession();
  } finally {
    queryClient.setQueryData(sessionKey, null);
    queryClient.removeQueries(privateQueries);
  }
}

let sessionEnding: Promise<void> | undefined;

export function endLocalSession(finishSession: () => Promise<unknown>) {
  sessionEnding ??= settleSessionEnd(finishSession).finally(() => {
    sessionEnding = undefined;
  });
  return sessionEnding;
}

function onQueryError(error: Error, query: { meta?: Record<string, unknown> }) {
  if (query.meta?.private === true && error instanceof ApiError && error.status === 401) {
    void endLocalSession(getMobileAuth().clearStorage).catch(() => {
      // The navigation guard has already dropped the session from memory.
    });
  }
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: onQueryError }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: (count, error) =>
        count < 1 &&
        error instanceof ApiError &&
        (error.kind === "network" || error.kind === "timeout" || (error.status ?? 0) >= 500),
    },
  },
});

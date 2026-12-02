import { forgetLastProjectId } from "@/features/projects/services/last-project";
import { getMobileAuth } from "@/lib/auth/client";
import { endLocalSession } from "@/lib/query/query-client";

export async function restoreSession(signal: AbortSignal) {
  const { client, clearStorage } = getMobileAuth();
  if (!(await client.getCookie())) {
    return null;
  }
  const { data, error } = await client.getSession({ fetchOptions: { signal } });
  if (error?.status === 401 || (!error && !data)) {
    await clearStorage();
    return null;
  }
  if (error) {
    throw new Error(error.message ?? "Could not check your Planie session.");
  }
  return data;
}

export async function signOut() {
  const { client, clearStorage } = getMobileAuth();
  async function revokeSession() {
    try {
      const { error } = await client.signOut();
      if (error && error.status !== 401) {
        throw new Error(error.message ?? "The API could not confirm sign-out.");
      }
    } finally {
      await clearStorage();
      await forgetLastProjectId();
    }
  }

  await endLocalSession(revokeSession);
}

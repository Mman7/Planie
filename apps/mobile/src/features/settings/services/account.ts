import { z } from "zod";
import { authedRequest } from "@/lib/api/authed";
import { getMobileAuth } from "@/lib/auth/client";
import { endLocalSession } from "@/lib/query/query-client";

export async function updateProfileName(name: string) {
  const { client } = getMobileAuth();
  const { error } = await client.updateUser({ name: name.trim() });
  if (error) {
    throw new Error(error.message ?? "Could not update your display name.");
  }
}

export async function changePassword(currentPassword: string, newPassword: string) {
  const { client } = getMobileAuth();
  const { error } = await client.changePassword({
    currentPassword,
    newPassword,
    revokeOtherSessions: true,
  });
  if (error) {
    throw new Error(error.message ?? "Could not change your password.");
  }
}

export async function deleteAccount(password: string, confirmation: string) {
  const { clearStorage } = getMobileAuth();
  const result = await authedRequest("/api/account", z.object({ deleted: z.boolean() }), {
    method: "DELETE",
    body: { password, confirmation },
  });
  await endLocalSession(clearStorage);
  return result;
}

export async function checkGeminiConnection() {
  return authedRequest("/api/ai/playground", z.object({ text: z.string() }), {
    method: "POST",
    body: { prompt: "Reply with OK.", maxOutputTokens: 64 },
    timeoutMs: 20_000,
  });
}

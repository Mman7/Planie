export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8787";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  image?: string | null;
};

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const response = await fetch(`${API_URL}/api/auth/me`, {
    credentials: "include",
  });

  if (!response.ok) return null;

  const payload = (await response.json()) as {
    data?: { user?: CurrentUser };
  };
  return payload.data?.user ?? null;
}

export async function signOut() {
  const response = await fetch(`${API_URL}/api/auth/sign-out`, {
    method: "POST",
    credentials: "include",
  });
  if (!response.ok) throw new Error("Unable to sign out");
}

export async function updateDisplayName(name: string) {
  const response = await fetch(`${API_URL}/api/auth/update-user`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!response.ok) throw new Error("Unable to update your display name");
}

export async function changePassword(currentPassword: string, newPassword: string) {
  const response = await fetch(`${API_URL}/api/auth/change-password`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ currentPassword, newPassword, revokeOtherSessions: true }),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new Error(body?.message ?? "Unable to change your password");
  }
}

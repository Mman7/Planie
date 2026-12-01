import { useEffect, useMemo } from "react";
import type { CurrentUser } from "@/lib/auth";
import { readLastProject } from "@/lib/last-project";
import { createDeviceSettingsRepository, useSettingsStore } from "@/lib/settings";

export function useCurrentUser(account: CurrentUser | null) {
  const accountId = account?.id;
  const rememberedProjectId = useMemo(
    () => (accountId ? readLastProject(accountId) : undefined),
    [accountId],
  );
  const profile = useSettingsStore((state) => state.original?.profile);
  useEffect(() => {
    if (account) useSettingsStore.getState().loadSettings(createDeviceSettingsRepository(account));
  }, [account]);
  const preferencesReady = account !== null && profile?.email === account.email;
  return {
    user: preferencesReady ? { ...account, name: profile.name } : account,
    rememberedProjectId,
    preferencesReady,
  };
}

import { useEffect } from "react";
import { syncInbox } from "@/lib/inbox";
import { useSettingsStore } from "@/lib/settings";

export function useInboxSync(userId?: string) {
  const settings = useSettingsStore((state) => state.original);
  useEffect(() => {
    if (!userId || !settings) return;
    const refresh = () => {
      if (document.visibilityState === "visible")
        void syncInbox(userId, settings).catch(() => undefined);
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    const timer = window.setInterval(refresh, 60_000);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [settings, userId]);
}

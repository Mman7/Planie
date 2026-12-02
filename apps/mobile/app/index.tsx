import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { useSession } from "@/features/auth/hooks/useSession";
import { getLastProjectId } from "@/features/projects/services/last-project";

export default function Index() {
  const session = useSession();
  const [lastProjectId, setLastProjectId] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    void getLastProjectId().then(setLastProjectId, () => {
      setLastProjectId(null);
    });
  }, []);

  if (!session.data) {
    return <Redirect href="/login" />;
  }
  if (lastProjectId === undefined) {
    return null;
  }
  return <Redirect href={lastProjectId ? `/projects/${lastProjectId}` : "/dashboard"} />;
}

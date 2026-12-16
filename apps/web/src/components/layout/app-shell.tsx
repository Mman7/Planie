"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { AuthGate } from "@/components/auth/auth-gate";
import { PlannerLayout } from "./planner-layout";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [client] = useState(() => new QueryClient());

  if (pathname === "/login") return children;

  return (
    <QueryClientProvider client={client}>
      <AuthGate>
        {(user, version) => (
          <PlannerLayout key={version} account={user}>
            {children}
          </PlannerLayout>
        )}
      </AuthGate>
    </QueryClientProvider>
  );
}

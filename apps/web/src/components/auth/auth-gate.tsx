"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getCurrentUser, SESSION_EXPIRED, type CurrentUser } from "@/lib/auth";
import { Button } from "@/components/ui/button";

function sameAccount(previous: CurrentUser | undefined, current: CurrentUser) {
  return (
    previous?.id === current.id &&
    previous.name === current.name &&
    previous.email === current.email &&
    previous.image === current.image
  );
}

export function AuthGate({
  children,
}: {
  children: (user: CurrentUser | null, accountVersion: number) => ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [session, setSession] = useState<{ user: CurrentUser; version: number }>();
  const user = session?.user;
  const [failed, setFailed] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    const login = pathname.startsWith("/invite/")
      ? `/login?next=${encodeURIComponent(pathname)}`
      : "/login";
    function closeSession() {
      active = false;
      setSession(undefined);
      setRedirecting(true);
      router.replace(login);
    }
    window.addEventListener(SESSION_EXPIRED, closeSession);
    void getCurrentUser()
      .then((current) => {
        if (!active) return;
        if (!current) closeSession();
        else {
          setFailed(false);
          setSession((previous) => {
            if (previous && sameAccount(previous.user, current)) return previous;
            const switchedAccounts = previous && previous.user.id !== current.id;
            return {
              user: current,
              version: (previous?.version ?? 0) + Number(Boolean(switchedAccounts)),
            };
          });
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      window.removeEventListener(SESSION_EXPIRED, closeSession);
    };
  }, [pathname, retry, router]);

  return (
    <>
      {(failed || !user) && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[#f7f8fc] text-sm text-[#858698]">
          {failed ? (
            <div className="grid justify-items-center gap-3">
              <p role="alert">
                Could not verify your session. Check your connection and try again.
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  setFailed(false);
                  setRetry((value) => value + 1);
                }}
              >
                Retry
              </Button>
            </div>
          ) : (
            <p role="status">Checking your session...</p>
          )}
        </div>
      )}
      {!failed && !redirecting && children(user ?? null, session?.version ?? 0)}
    </>
  );
}

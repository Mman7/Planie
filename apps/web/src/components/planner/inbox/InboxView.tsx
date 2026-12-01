import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { listInbox, markInboxItemRead, syncInbox, type InboxItem } from "@/lib/inbox";
import { useSettingsStore } from "@/lib/settings";
import { PageHeader } from "../view-common";

function projectPath({ projectId, taskId }: InboxItem) {
  const query = new URLSearchParams();
  if (projectId) query.set("id", projectId);
  if (taskId) query.set("task", taskId);
  return `/project?${query.toString()}`;
}

export function InboxView({ userId, email }: { userId: string; email: string }) {
  const [items, setItems] = useState<InboxItem[]>();
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const settings = useSettingsStore((state) =>
    state.original?.profile.email === email ? state.original : null,
  );
  const enabled = settings?.notifications.inAppEnabled === true;

  useEffect(() => {
    if (!settings || !enabled) return;
    let active = true;
    void syncInbox(userId, settings)
      .catch(() => undefined)
      .then(listInbox)
      .then(
        (latest) => {
          if (active) setItems(latest);
        },
        () => {
          if (active) setError("Unable to load inbox items");
        },
      );
    return () => {
      active = false;
    };
  }, [userId, settings, enabled, version]);

  async function markRead(id: string) {
    try {
      await markInboxItemRead(id);
      setItems((current) =>
        current?.map((item) =>
          item.id === id ? { ...item, readAt: new Date().toISOString() } : item,
        ),
      );
    } catch {
      setError("Unable to mark this item read");
    }
  }

  return (
    <div>
      <PageHeader
        title="Inbox"
        description="Assignments, project updates, and reminders."
        action={
          <Button
            variant="outline"
            onClick={() => {
              setError("");
              setVersion((value) => value + 1);
            }}
          >
            Refresh
          </Button>
        }
      />
      {!enabled && (
        <p className="text-sm">
          In-app notifications are turned off in{" "}
          <Link className="underline" href="/settings#notifications">
            Settings
          </Link>
          .
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {enabled && items?.length === 0 && (
        <p className="text-sm text-muted-foreground">Your inbox is empty.</p>
      )}
      {enabled && (
        <ul className="space-y-2">
          {items?.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-white p-3"
            >
              <div>
                <p className={item.readAt ? "text-sm" : "text-sm font-semibold"}>{item.text}</p>
                <p className="text-xs text-muted-foreground">
                  {new Date(item.createdAt).toLocaleDateString()}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {item.projectId && (
                  <Link className="text-sm underline" href={projectPath(item)}>
                    Open project
                  </Link>
                )}
                {!item.readAt && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      void markRead(item.id);
                    }}
                  >
                    Mark read
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

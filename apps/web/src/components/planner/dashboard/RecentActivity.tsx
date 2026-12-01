import { useEffect, useState } from "react";
import Link from "next/link";
import { listActivity, type ActivityItem } from "@/lib/inbox";
import { SectionTitle } from "../view-common";

export function RecentActivity({ enabled }: { enabled: boolean }) {
  const [items, setItems] = useState<ActivityItem[]>();
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void listActivity().then(
      (latest) => {
        if (active) setItems(latest);
      },
      () => {
        if (active) setError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [enabled]);
  return (
    <section className="flex min-w-0 flex-col">
      <SectionTitle>Recent activity</SectionTitle>
      <ActivityBody items={items} error={error} />
    </section>
  );
}

function ActivityBody({ items, error }: { items?: ActivityItem[]; error: boolean }) {
  if (error)
    return (
      <p role="alert" className="rounded-xl border bg-white p-4 text-sm">
        Could not load recent activity.
      </p>
    );
  if (!items)
    return (
      <p className="rounded-xl border bg-white p-4 text-sm" role="status">
        Loading activity…
      </p>
    );
  if (items.length === 0)
    return (
      <p className="grid min-h-44 flex-1 place-items-center rounded-2xl border border-dashed border-[#dcd4e9] p-4 text-sm text-muted-foreground">
        No recent activity.
      </p>
    );
  return (
    <ul className="divide-y overflow-hidden rounded-2xl border border-[#e3ddef] bg-white">
      {items.map((item) => (
        <li key={item.id} className="px-4 py-2">
          <Link
            className="text-sm underline"
            href={`/project?id=${encodeURIComponent(item.projectId)}`}
          >
            {item.text}
          </Link>
          <p className="text-xs text-muted-foreground">
            {item.projectName} · {new Date(item.createdAt).toLocaleDateString()}
          </p>
        </li>
      ))}
    </ul>
  );
}

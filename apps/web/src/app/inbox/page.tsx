"use client";

import { usePlannerLayout } from "@/hooks/planner/usePlannerLayout";
import { InboxView } from "@/components/planner/inbox/InboxView";

export default function InboxPage() {
  const { user } = usePlannerLayout();
  return user ? <InboxView key={user.id} userId={user.id} email={user.email} /> : null;
}

"use client";

import { usePlannerLayout } from "@/components/planner/planner-layout";
import { InboxView } from "@/components/planner/inbox/InboxView";

export default function InboxPage() {
  const { user } = usePlannerLayout();
  return user ? <InboxView key={user.id} userId={user.id} /> : null;
}

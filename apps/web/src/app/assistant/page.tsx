import { Suspense } from "react";
import { AssistantView } from "@/components/planner/assistant/AssistantView";

export default function AssistantPage() {
  return (
    <Suspense fallback={<p role="status">Loading Assistant…</p>}>
      <AssistantView />
    </Suspense>
  );
}

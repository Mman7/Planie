"use client";

import { useRouter } from "next/navigation";
import { startTransition, useState } from "react";
import { CreateProjectView } from "@/components/planner/create/create-project-view";
import { usePlannerLayout } from "@/hooks/planner/usePlannerLayout";
import { generateProjectTransformation, type ProjectTransformationResponse } from "@/lib/api";
import { InitialPlanReview } from "@/components/planner/create/InitialPlanReview";

export default function CreatePage() {
  const router = useRouter();
  const { addProject, refreshProjects } = usePlannerLayout();
  const [pendingProjectId, setPendingProjectId] = useState("");
  const [review, setReview] = useState<{
    projectId: string;
    proposal: ProjectTransformationResponse;
  }>();

  if (review)
    return (
      <InitialPlanReview
        {...review}
        onApplied={async () => {
          await refreshProjects();
          router.push(`/project?id=${encodeURIComponent(review.projectId)}`);
        }}
        onRejected={() => {
          startTransition(() => {
            setPendingProjectId("");
            setReview(undefined);
            router.replace(`/project?id=${encodeURIComponent(review.projectId)}`);
          });
        }}
      />
    );

  return (
    <CreateProjectView
      onCreateProject={async (name, description, options, withAI) => {
        const projectName = name || "New project";
        const id =
          pendingProjectId || (await addProject(projectName, description, options.dueDate));
        if (!pendingProjectId) setPendingProjectId(id);

        if (withAI) {
          const instruction = [
            "Create a complete initial project plan with practical phases and actionable tasks based on this project description.",
            options.dueDate
              ? `Finish by ${options.dueDate}.`
              : "Leave task dates unspecified unless the project description supplies them.",
            options.teamSize ? `The team has ${options.teamSize} people.` : "",
          ]
            .filter(Boolean)
            .join(" ");

          try {
            const proposal = await generateProjectTransformation(id, instruction);
            setReview({ projectId: id, proposal });
            return;
          } catch (error) {
            await refreshProjects().catch(() => undefined);
            throw error;
          }
        }

        await refreshProjects();
        router.push(`/project?id=${encodeURIComponent(id)}`);
      }}
    />
  );
}

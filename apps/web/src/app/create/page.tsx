"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CreateProjectView } from "@/components/planner/create/create-project-view";
import { usePlannerLayout } from "@/components/planner/planner-layout";
import { confirmProjectTransformation, generateProjectTransformation } from "@/lib/api";

export default function CreatePage() {
  const router = useRouter();
  const { addProject, refreshProjects } = usePlannerLayout();
  const [pendingProjectId, setPendingProjectId] = useState("");

  return (
    <CreateProjectView
      onCreateProject={async (name, description, options, withAI) => {
        const projectName = name || "New project";
        const id =
          pendingProjectId ||
          (await addProject(projectName, description, options.dueDate));
        if (!pendingProjectId) setPendingProjectId(id);

        if (withAI) {
          const instruction = [
            "Create a complete initial project plan with practical phases and actionable tasks based on this project description.",
            options.dueDate
              ? `Finish by ${options.dueDate}.`
              : "Choose a reasonable schedule starting today.",
            options.teamSize ? `The team has ${options.teamSize} people.` : "",
          ]
            .filter(Boolean)
            .join(" ");

          try {
            const proposal = await generateProjectTransformation(id, instruction);
            await confirmProjectTransformation(id, proposal.proposalId);
          } catch (error) {
            await refreshProjects();
            throw error;
          }
        }

        await refreshProjects();
        router.push(`/project?id=${encodeURIComponent(id)}`);
      }}
    />
  );
}

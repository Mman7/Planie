import { useLocalSearchParams } from "expo-router";
import { ProjectScreen } from "@/features/projects/components/project/ProjectScreen";

export default function ProjectRoute() {
  const { projectId } = useLocalSearchParams<{ projectId?: string | string[] }>();
  return (
    <ProjectScreen
      projectId={typeof projectId === "string" ? projectId : undefined}
      section="overview"
    />
  );
}

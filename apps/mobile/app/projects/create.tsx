import { Stack } from "expo-router";
import { CreateProjectScreen } from "@/features/projects/components/create/CreateProjectScreen";

export default function CreateProjectRoute() {
  return (
    <>
      <Stack.Screen options={{ title: "Create project" }} />
      <CreateProjectScreen />
    </>
  );
}

import { Stack } from "expo-router";
import { TemplatesScreen } from "@/features/projects/components/templates/TemplatesScreen";

export default function TemplatesRoute() {
  return (
    <>
      <Stack.Screen options={{ title: "Templates" }} />
      <TemplatesScreen />
    </>
  );
}

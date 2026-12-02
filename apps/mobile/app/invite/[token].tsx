import { Stack, useLocalSearchParams } from "expo-router";
import { InviteScreen } from "@/features/projects/components/invite/InviteScreen";

export default function InviteRoute() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  return (
    <>
      <Stack.Screen options={{ title: "Invitation" }} />
      <InviteScreen token={typeof token === "string" ? token : undefined} />
    </>
  );
}

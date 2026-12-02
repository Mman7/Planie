import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Text, View } from "react-native";
import { ScreenContainer } from "@/components/layout/ScreenContainer";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ScreenState } from "@/components/ui/ScreenState";
import { acceptInvitation } from "../../services/projects";

export function InviteScreen({ token }: { token?: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const accept = useMutation({
    mutationFn: (inviteToken: string) => acceptInvitation(inviteToken),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      router.replace({
        pathname: "/projects/[projectId]",
        params: { projectId: result.projectId },
      });
    },
  });

  if (!token) {
    return (
      <ScreenContainer title="Project Invitation">
        <ScreenState message="This invitation link is invalid." error />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer title="Project Invitation">
      <Card>
        <Text className="text-[15px] text-foreground">
          You have been invited to collaborate on a Planie project.
        </Text>
        {accept.isError ? <ScreenState message={accept.error.message} error /> : null}
        <View className="gap-2">
          <Button
            title={accept.isPending ? "Joining project…" : "Accept Invitation"}
            disabled={accept.isPending}
            onPress={() => {
              accept.mutate(token);
            }}
          />
          <Button
            title="Cancel"
            secondary
            onPress={() => {
              router.replace("/(tabs)/projects");
            }}
          />
        </View>
      </Card>
    </ScreenContainer>
  );
}

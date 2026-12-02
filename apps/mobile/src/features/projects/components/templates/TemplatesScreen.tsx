import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Alert, Text, View } from "react-native";
import { ScreenContainer } from "@/components/layout/ScreenContainer";
import { Badge, BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ScreenState } from "@/components/ui/ScreenState";
import { createFromTemplate, deleteTemplate, listTemplates } from "../../services/templates";

export function TemplatesScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const templates = useQuery({
    queryKey: ["templates", "list"],
    queryFn: ({ signal }) => listTemplates(signal),
    meta: { private: true },
  });

  const useTemplate = useMutation({
    mutationFn: (id: string) => createFromTemplate(id),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      router.replace({ pathname: "/projects/[projectId]", params: { projectId: created.id } });
    },
    onError: (err) => {
      Alert.alert("Template error", err.message);
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteTemplate(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["templates", "list"] });
    },
    onError: (err) => {
      Alert.alert("Could not delete template", err.message);
    },
  });

  return (
    <ScreenContainer title="Project Templates">
      {templates.isPending ? <ScreenState message="Loading templates…" loading /> : null}
      {templates.isError ? (
        <ScreenState
          message={templates.error.message}
          error
          onRetry={() => {
            void templates.refetch();
          }}
        />
      ) : null}
      {templates.isSuccess && templates.data.length === 0 ? (
        <ScreenState message="No templates available yet." />
      ) : null}

      <View className="gap-2">
        {(templates.data ?? []).map((template) => (
          <Card key={template.id}>
            <View className="flex-row items-center justify-between gap-2">
              <Text className="flex-1 text-[15px] font-semibold text-foreground">
                {template.name}
              </Text>
              <Badge
                label={template.builtIn ? "Starter" : "Custom"}
                tone={template.builtIn ? BadgeTone.Primary : BadgeTone.Neutral}
              />
            </View>
            {template.description ? (
              <Text className="text-[13px] text-muted-foreground">{template.description}</Text>
            ) : null}
            <Text className="text-xs text-muted-foreground">
              {`${String(template.taskCount)} tasks`}
            </Text>
            <View className="mt-1 flex-row gap-2">
              <View className="flex-1">
                <Button
                  title="Use template"
                  disabled={useTemplate.isPending}
                  onPress={() => {
                    useTemplate.mutate(template.id);
                  }}
                />
              </View>
              {!template.builtIn ? (
                <View className="flex-1">
                  <Button
                    title="Delete"
                    secondary
                    disabled={remove.isPending}
                    onPress={() => {
                      remove.mutate(template.id);
                    }}
                  />
                </View>
              ) : null}
            </View>
          </Card>
        ))}
      </View>
    </ScreenContainer>
  );
}

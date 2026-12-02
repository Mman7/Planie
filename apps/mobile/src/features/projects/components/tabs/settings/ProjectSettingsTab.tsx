import { ProjectStatus } from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { Badge, BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { TextField } from "@/components/ui/TextField";
import { ProjectRole } from "@/constants/enums";
import { deleteProject, updateProject, type ProjectRecord } from "../../../services/projects";
import {
  createInvitation,
  listMembers,
  removeMember,
  updateMemberRole,
} from "../../../services/task-extras";
import { saveTemplate } from "../../../services/templates";

function MembersSection({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const members = useQuery({
    queryKey: ["projects", "members", projectId],
    queryFn: ({ signal }) => listMembers(projectId, signal),
    meta: { private: true },
  });
  const invite = useMutation({
    mutationFn: (role: ProjectRole) => createInvitation(projectId, role),
    onSuccess: (res) => {
      setInviteToken(res.token);
    },
    onError: (err) => {
      Alert.alert("Invite failed", err.message);
    },
  });
  const changeRole = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: ProjectRole }) =>
      updateMemberRole(projectId, userId, role),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["projects", "members", projectId] }),
  });
  const kickMember = useMutation({
    mutationFn: (userId: string) => removeMember(projectId, userId),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["projects", "members", projectId] }),
  });

  return (
    <Card>
      <Text className="text-lg font-semibold text-foreground">Members & Invitations</Text>
      <View className="flex-row gap-2">
        <View className="flex-1">
          <Button
            title="Invite Editor"
            secondary
            disabled={invite.isPending}
            onPress={() => {
              invite.mutate(ProjectRole.Editor);
            }}
          />
        </View>
        <View className="flex-1">
          <Button
            title="Invite Viewer"
            secondary
            disabled={invite.isPending}
            onPress={() => {
              invite.mutate(ProjectRole.Viewer);
            }}
          />
        </View>
      </View>
      {inviteToken ? (
        <Text
          selectable
          className="rounded-lg bg-background p-2.5 text-[13px] text-primary"
        >{`Invite token: ${inviteToken}`}</Text>
      ) : null}
      {(members.data ?? []).map((member) => (
        <View
          key={member.id}
          className="flex-row items-center justify-between border-t border-border py-2"
        >
          <View className="flex-1">
            <Text className="mb-1 text-[15px] font-semibold text-foreground">{member.name}</Text>
            <Badge
              label={member.role}
              tone={member.role === ProjectRole.Owner ? BadgeTone.Primary : BadgeTone.Neutral}
            />
          </View>
          {member.role !== ProjectRole.Owner ? (
            <View className="flex-row gap-3">
              <Pressable
                onPress={() => {
                  changeRole.mutate({
                    userId: member.id,
                    role:
                      member.role === ProjectRole.Editor ? ProjectRole.Viewer : ProjectRole.Editor,
                  });
                }}
              >
                <Text className="text-[13px] font-semibold text-primary">
                  {member.role === ProjectRole.Editor ? "Make Viewer" : "Make Editor"}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  kickMember.mutate(member.id);
                }}
              >
                <Text className="text-[13px] font-semibold text-destructive">Remove</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ))}
    </Card>
  );
}

function TemplateSection({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const [templateName, setTemplateName] = useState("");
  const exportTemplate = useMutation({
    mutationFn: () => saveTemplate(projectId, templateName.trim()),
    onSuccess: () => {
      setTemplateName("");
      void queryClient.invalidateQueries({ queryKey: ["templates"] });
      Alert.alert("Saved", "Project saved as template.");
    },
    onError: (err) => {
      Alert.alert("Template error", err.message);
    },
  });

  return (
    <Card>
      <Text className="text-lg font-semibold text-foreground">Save as Template</Text>
      <TextField
        label="Template name"
        placeholder="e.g. Mobile Launch Playbook"
        value={templateName}
        onChangeText={setTemplateName}
      />
      <Button
        title={exportTemplate.isPending ? "Saving…" : "Save Template"}
        secondary
        disabled={!templateName.trim() || exportTemplate.isPending}
        onPress={() => {
          exportTemplate.mutate();
        }}
      />
    </Card>
  );
}

export function ProjectSettingsTab({ project }: { project: ProjectRecord }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description ?? "");
  const [dueDate, setDueDate] = useState(project.dueDate ?? "");

  useEffect(() => {
    setName(project.name);
    setDescription(project.description ?? "");
    setDueDate(project.dueDate ?? "");
  }, [project]);

  const save = useMutation({
    mutationFn: () =>
      updateProject(project.id, {
        name: name.trim(),
        description: description.trim(),
        dueDate: dueDate.trim() || null,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      Alert.alert("Saved", "Project settings updated.");
    },
    onError: (err) => {
      Alert.alert("Save failed", err.message);
    },
  });

  const toggleArchive = useMutation({
    mutationFn: () =>
      updateProject(project.id, {
        status:
          project.status === ProjectStatus.Archived
            ? (project.archivedFromStatus ?? ProjectStatus.Active)
            : ProjectStatus.Archived,
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["projects"] }),
    onError: (err) => {
      Alert.alert("Archive failed", err.message);
    },
  });

  const remove = useMutation({
    mutationFn: () => deleteProject(project.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      router.replace("/(tabs)/projects");
    },
    onError: (err) => {
      Alert.alert("Delete failed", err.message);
    },
  });

  const isArchived = project.status === ProjectStatus.Archived;

  return (
    <View className="gap-4">
      <Card>
        <Text className="text-lg font-semibold text-foreground">General</Text>
        <TextField label="Project name" value={name} onChangeText={setName} />
        <TextField
          label="Description"
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
          className="min-h-[72px] pt-2.5"
        />
        <TextField
          label="Due date (YYYY-MM-DD)"
          value={dueDate}
          onChangeText={setDueDate}
          placeholder="2026-12-31"
          autoCapitalize="none"
        />
        <Button
          title={save.isPending ? "Saving…" : "Save Settings"}
          disabled={save.isPending || !name.trim()}
          onPress={() => {
            save.mutate();
          }}
        />
      </Card>
      <TemplateSection projectId={project.id} />
      <MembersSection projectId={project.id} />
      <Card>
        <Text className="text-lg font-semibold text-foreground">Danger Zone</Text>
        <Button
          title={isArchived ? "Unarchive Project" : "Archive Project"}
          secondary
          disabled={toggleArchive.isPending}
          onPress={() => {
            toggleArchive.mutate();
          }}
        />
        <Button
          title="Delete Project"
          secondary
          disabled={remove.isPending}
          onPress={() => {
            Alert.alert("Delete project", `Permanently delete "${project.name}"?`, [
              { text: "Cancel", style: "cancel" },
              {
                text: "Delete",
                style: "destructive",
                onPress: () => {
                  remove.mutate();
                },
              },
            ]);
          }}
        />
      </Card>
    </View>
  );
}

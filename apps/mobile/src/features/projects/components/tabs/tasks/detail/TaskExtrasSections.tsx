import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { Badge, BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { TextField } from "@/components/ui/TextField";
import { cn } from "@/lib/utils";
import {
  addDependency,
  removeDependency,
  type ApiDependency,
  type ApiTask,
} from "../../../../services/planning";
import {
  addComment,
  createLabel,
  createTimeEntry,
  deleteComment,
  deleteTimeEntry,
  getTimeLog,
  listComments,
  listLabels,
  setLabelApplied,
} from "../../../../services/task-extras";

export function TaskLabelsSection({ projectId, taskId }: { projectId: string; taskId: string }) {
  const queryClient = useQueryClient();
  const [newLabelName, setNewLabelName] = useState("");
  const labels = useQuery({
    queryKey: ["tasks", "labels", projectId, taskId],
    queryFn: ({ signal }) => listLabels(projectId, taskId, signal),
    meta: { private: true },
  });
  const invalidate = () =>
    void queryClient.invalidateQueries({ queryKey: ["tasks", "labels", projectId, taskId] });

  const toggleLabel = useMutation({
    mutationFn: ({ id, applied }: { id: string; applied: boolean }) =>
      setLabelApplied(projectId, taskId, id, applied),
    onSuccess: invalidate,
  });
  const addNewLabel = useMutation({
    mutationFn: () =>
      createLabel(projectId, taskId, { name: newLabelName.trim(), color: "#7663C8" }),
    onSuccess: () => {
      setNewLabelName("");
      invalidate();
    },
  });

  return (
    <Card>
      <Text className="text-lg font-semibold text-foreground">Labels</Text>
      <View className="flex-row flex-wrap gap-1.5">
        {(labels.data ?? []).map((label) => (
          <Pressable
            key={label.id}
            className={cn(
              "rounded-full border border-border bg-background px-2.5 py-1.5",
              label.applied && "border-primary bg-secondary",
            )}
            onPress={() => {
              toggleLabel.mutate({ id: label.id, applied: !label.applied });
            }}
          >
            <Text className="text-xs font-medium text-foreground">
              {label.applied ? `✓ ${label.name}` : label.name}
            </Text>
          </Pressable>
        ))}
      </View>
      <View className="flex-row items-end gap-2">
        <View className="flex-1">
          <TextField
            label="New label"
            placeholder="e.g. Urgent"
            value={newLabelName}
            onChangeText={setNewLabelName}
          />
        </View>
        <Button
          title="Add"
          disabled={!newLabelName.trim() || addNewLabel.isPending}
          onPress={() => {
            addNewLabel.mutate();
          }}
        />
      </View>
    </Card>
  );
}

export function TaskTimeSection({ projectId, taskId }: { projectId: string; taskId: string }) {
  const queryClient = useQueryClient();
  const [logMinutes, setLogMinutes] = useState("");
  const timeLog = useQuery({
    queryKey: ["tasks", "time", projectId, taskId],
    queryFn: ({ signal }) => getTimeLog(projectId, taskId, signal),
    meta: { private: true },
  });
  const invalidate = () =>
    void queryClient.invalidateQueries({ queryKey: ["tasks", "time", projectId, taskId] });

  const addTime = useMutation({
    mutationFn: () =>
      createTimeEntry(projectId, taskId, {
        date: new Date().toISOString().slice(0, 10),
        minutes: Math.max(1, Math.round(Number(logMinutes))),
      }),
    onSuccess: () => {
      setLogMinutes("");
      invalidate();
    },
  });
  const removeTime = useMutation({
    mutationFn: (entryId: string) => deleteTimeEntry(projectId, taskId, entryId),
    onSuccess: invalidate,
  });

  return (
    <Card>
      <View className="flex-row items-center justify-between">
        <Text className="text-lg font-semibold text-foreground">Time Tracking</Text>
        <Badge label={`${String(timeLog.data?.totalMinutes ?? 0)} min`} tone={BadgeTone.Primary} />
      </View>
      <View className="flex-row items-end gap-2">
        <View className="flex-1">
          <TextField
            label="Log minutes"
            placeholder="30"
            keyboardType="numeric"
            value={logMinutes}
            onChangeText={setLogMinutes}
          />
        </View>
        <Button
          title="Log"
          disabled={!logMinutes.trim() || Number(logMinutes) <= 0 || addTime.isPending}
          onPress={() => {
            addTime.mutate();
          }}
        />
      </View>
      {(timeLog.data?.entries ?? []).map((entry) => (
        <View
          key={entry.id}
          className="flex-row items-center justify-between border-t border-border py-1.5"
        >
          <Text className="text-sm text-foreground">
            {`${entry.date} — ${String(entry.minutes)} min`}
          </Text>
          <Pressable
            onPress={() => {
              removeTime.mutate(entry.id);
            }}
          >
            <Text className="text-[13px] font-semibold text-destructive">Delete</Text>
          </Pressable>
        </View>
      ))}
    </Card>
  );
}

export function TaskDependenciesSection({
  projectId,
  taskId,
  allTasks,
  dependencies,
}: {
  projectId: string;
  taskId: string;
  allTasks: ApiTask[];
  dependencies: ApiDependency[];
}) {
  const queryClient = useQueryClient();
  const invalidate = () =>
    void queryClient.invalidateQueries({ queryKey: ["projects", "plan", projectId] });
  const addDep = useMutation({
    mutationFn: (dependsOnTaskId: string) => addDependency(projectId, taskId, dependsOnTaskId),
    onSuccess: invalidate,
    onError: (err) => {
      Alert.alert("Dependency error", err.message);
    },
  });
  const removeDep = useMutation({
    mutationFn: (dependsOnTaskId: string) => removeDependency(projectId, taskId, dependsOnTaskId),
    onSuccess: invalidate,
  });

  const taskDeps = dependencies.filter((d) => d.taskId === taskId);
  const otherTasks = allTasks.filter(
    (t) => t.id !== taskId && !taskDeps.some((d) => d.dependsOnTaskId === t.id),
  );

  return (
    <Card>
      <Text className="text-lg font-semibold text-foreground">Dependencies</Text>
      {taskDeps.length === 0 ? (
        <Text className="text-[13px] text-muted-foreground">No dependencies.</Text>
      ) : (
        taskDeps.map((dep) => {
          const target = allTasks.find((t) => t.id === dep.dependsOnTaskId);
          return (
            <View
              key={dep.id}
              className="flex-row items-center justify-between border-t border-border py-1.5"
            >
              <Text className="text-sm text-foreground">
                {target?.title ?? dep.dependsOnTaskId}
              </Text>
              <Pressable
                onPress={() => {
                  removeDep.mutate(dep.dependsOnTaskId);
                }}
              >
                <Text className="text-[13px] font-semibold text-destructive">Remove</Text>
              </Pressable>
            </View>
          );
        })
      )}
      {otherTasks.length > 0 ? (
        <>
          <Text className="text-[13px] font-medium text-foreground">Add prerequisite task</Text>
          <View className="flex-row flex-wrap gap-1.5">
            {otherTasks.slice(0, 6).map((candidate) => (
              <Pressable
                key={candidate.id}
                className="rounded-full border border-border bg-background px-2.5 py-1.5"
                onPress={() => {
                  addDep.mutate(candidate.id);
                }}
              >
                <Text className="text-xs font-medium text-foreground">{`+ ${candidate.title}`}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
    </Card>
  );
}

export function TaskCommentsSection({ projectId, taskId }: { projectId: string; taskId: string }) {
  const queryClient = useQueryClient();
  const [commentText, setCommentText] = useState("");
  const comments = useQuery({
    queryKey: ["tasks", "comments", projectId, taskId],
    queryFn: ({ signal }) => listComments(projectId, taskId, signal),
    meta: { private: true },
  });
  const invalidate = () =>
    void queryClient.invalidateQueries({ queryKey: ["tasks", "comments", projectId, taskId] });

  const postComment = useMutation({
    mutationFn: () => addComment(projectId, taskId, commentText.trim()),
    onSuccess: () => {
      setCommentText("");
      invalidate();
    },
  });

  const removeComment = useMutation({
    mutationFn: (commentId: string) => deleteComment(projectId, taskId, commentId),
    onSuccess: invalidate,
  });

  return (
    <Card>
      <Text className="text-lg font-semibold text-foreground">Comments</Text>
      {(comments.data ?? []).map((comment) => (
        <View key={comment.id} className="gap-1 border-t border-border py-2">
          <View className="flex-row items-center justify-between">
            <Text className="text-[13px] font-semibold text-primary">{comment.author}</Text>
            <Pressable
              onPress={() => {
                removeComment.mutate(comment.id);
              }}
            >
              <Text className="text-[13px] font-semibold text-destructive">Delete</Text>
            </Pressable>
          </View>
          <Text className="text-sm text-foreground">{comment.content}</Text>
        </View>
      ))}
      <TextField
        label="Add a comment"
        placeholder="Write a comment…"
        value={commentText}
        onChangeText={setCommentText}
      />
      <Button
        title={postComment.isPending ? "Posting…" : "Post Comment"}
        disabled={!commentText.trim() || postComment.isPending}
        onPress={() => {
          postComment.mutate();
        }}
      />
    </Card>
  );
}

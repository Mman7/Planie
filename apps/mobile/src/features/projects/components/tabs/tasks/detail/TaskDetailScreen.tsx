import { Priority, TaskStatus } from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Pressable, Text, TextInput, View } from "react-native";
import { ScreenContainer } from "@/components/layout/ScreenContainer";
import { SegmentedControl } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ScreenState } from "@/components/ui/ScreenState";
import { TextField } from "@/components/ui/TextField";
import { cn } from "@/lib/utils";
import {
  deleteTask,
  getProjectPlan,
  updateTask,
  type ApiPhase,
  type ApiTask,
} from "../../../../services/planning";
import { listMembers, type ProjectMember } from "../../../../services/task-extras";
import {
  TaskCommentsSection,
  TaskDependenciesSection,
  TaskLabelsSection,
  TaskTimeSection,
} from "./TaskExtrasSections";

const STATUS_OPTIONS = [
  { value: TaskStatus.Todo, label: "Todo" },
  { value: TaskStatus.InProgress, label: "Doing" },
  { value: TaskStatus.InReview, label: "Review" },
  { value: TaskStatus.Completed, label: "Done" },
] as const;

const PRIORITY_OPTIONS = [
  { value: Priority.Low, label: "Low" },
  { value: Priority.Medium, label: "Med" },
  { value: Priority.High, label: "High" },
  { value: Priority.Urgent, label: "Urgent" },
] as const;

function ChipSelector({
  label,
  selectedId,
  options,
  onSelect,
}: {
  label: string;
  selectedId: string | null;
  options: { id: string; name: string }[];
  onSelect: (id: string | null) => void;
}) {
  if (options.length === 0) return null;
  return (
    <>
      <Text className="text-[13px] font-medium text-foreground">{label}</Text>
      <View className="flex-row flex-wrap gap-1.5">
        <Pressable
          className={cn(
            "rounded-full border border-border bg-background px-2.5 py-1.5",
            selectedId === null && "border-primary bg-secondary",
          )}
          onPress={() => {
            onSelect(null);
          }}
        >
          <Text className="text-xs font-medium text-foreground">Unassigned</Text>
        </Pressable>
        {options.map((opt) => (
          <Pressable
            key={opt.id}
            className={cn(
              "rounded-full border border-border bg-background px-2.5 py-1.5",
              selectedId === opt.id && "border-primary bg-secondary",
            )}
            onPress={() => {
              onSelect(opt.id);
            }}
          >
            <Text className="text-xs font-medium text-foreground">{opt.name}</Text>
          </Pressable>
        ))}
      </View>
    </>
  );
}

function TaskEditCard({
  projectId,
  task,
  phases,
  members,
}: {
  projectId: string;
  task: ApiTask;
  phases: ApiPhase[];
  members: ProjectMember[];
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description ?? "");
  const [status, setStatus] = useState<TaskStatus>(task.status);
  const [priority, setPriority] = useState<Priority>(task.priority);
  const [startDate, setStartDate] = useState(task.startDate ?? "");
  const [dueDate, setDueDate] = useState(task.dueDate ?? "");
  const [estimatedMinutes, setEstimatedMinutes] = useState(
    task.estimatedMinutes !== null ? String(task.estimatedMinutes) : "",
  );
  const [phaseId, setPhaseId] = useState<string | null>(task.phaseId);
  const [assigneeId, setAssigneeId] = useState<string | null>(task.assigneeId);

  useEffect(() => {
    setTitle(task.title);
    setDescription(task.description ?? "");
    setStatus(task.status);
    setPriority(task.priority);
    setStartDate(task.startDate ?? "");
    setDueDate(task.dueDate ?? "");
    setEstimatedMinutes(task.estimatedMinutes !== null ? String(task.estimatedMinutes) : "");
    setPhaseId(task.phaseId);
    setAssigneeId(task.assigneeId);
  }, [task]);

  const saveTask = useMutation({
    mutationFn: () =>
      updateTask(projectId, task.id, {
        title: title.trim(),
        description: description.trim() || null,
        status,
        priority,
        startDate: startDate.trim() || null,
        dueDate: dueDate.trim() || null,
        estimatedMinutes: estimatedMinutes.trim() ? Number(estimatedMinutes) : null,
        phaseId,
        assigneeId,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["projects", "plan", projectId] });
      Alert.alert("Saved", "Task updated.");
    },
    onError: (err) => {
      Alert.alert("Update failed", err.message);
    },
  });

  return (
    <Card>
      <TextField label="Title" value={title} onChangeText={setTitle} />
      <Text className="text-[13px] font-medium text-foreground">Description</Text>
      <TextInput
        value={description}
        onChangeText={setDescription}
        multiline
        numberOfLines={3}
        textAlignVertical="top"
        className="min-h-[72px] rounded-[10px] border border-border bg-background px-3 pt-2.5 text-[15px] text-foreground"
      />
      <Text className="text-[13px] font-medium text-foreground">Status</Text>
      <SegmentedControl value={status} onChange={setStatus} options={STATUS_OPTIONS} />
      <Text className="text-[13px] font-medium text-foreground">Priority</Text>
      <SegmentedControl value={priority} onChange={setPriority} options={PRIORITY_OPTIONS} />
      <TextField
        label="Start date (YYYY-MM-DD)"
        value={startDate}
        onChangeText={setStartDate}
        placeholder="2026-12-01"
        autoCapitalize="none"
      />
      <TextField
        label="Due date (YYYY-MM-DD)"
        value={dueDate}
        onChangeText={setDueDate}
        placeholder="2026-12-15"
        autoCapitalize="none"
      />
      <TextField
        label="Estimated minutes"
        value={estimatedMinutes}
        onChangeText={setEstimatedMinutes}
        keyboardType="numeric"
        placeholder="60"
      />
      <ChipSelector label="Phase" selectedId={phaseId} options={phases} onSelect={setPhaseId} />
      <ChipSelector
        label="Assignee"
        selectedId={assigneeId}
        options={members}
        onSelect={setAssigneeId}
      />
      <Button
        title={saveTask.isPending ? "Saving…" : "Save Changes"}
        disabled={saveTask.isPending || !title.trim()}
        onPress={() => {
          saveTask.mutate();
        }}
      />
    </Card>
  );
}

function TaskDetailBody({ projectId, taskId }: { projectId: string; taskId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const plan = useQuery({
    queryKey: ["projects", "plan", projectId],
    queryFn: ({ signal }) => getProjectPlan(projectId, signal),
    meta: { private: true },
  });
  const members = useQuery({
    queryKey: ["projects", "members", projectId],
    queryFn: ({ signal }) => listMembers(projectId, signal),
    meta: { private: true },
  });
  const removeTask = useMutation({
    mutationFn: () => deleteTask(projectId, taskId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["projects", "plan", projectId] });
      router.back();
    },
    onError: (err) => {
      Alert.alert("Delete failed", err.message);
    },
  });

  if (plan.isPending) return <ScreenState message="Loading task…" loading />;
  if (plan.isError) return <ScreenState message={plan.error.message} error />;
  const task = plan.data.tasks.find((t) => t.id === taskId);
  if (!task) return <ScreenState message="Task not found." error />;

  return (
    <>
      <TaskEditCard
        projectId={projectId}
        task={task}
        phases={plan.data.phases}
        members={members.data ?? []}
      />
      <TaskLabelsSection projectId={projectId} taskId={taskId} />
      <TaskTimeSection projectId={projectId} taskId={taskId} />
      <TaskDependenciesSection
        projectId={projectId}
        taskId={taskId}
        allTasks={plan.data.tasks}
        dependencies={plan.data.dependencies}
      />
      <TaskCommentsSection projectId={projectId} taskId={taskId} />
      <Button
        title="Delete Task"
        secondary
        onPress={() => {
          Alert.alert("Delete task", `Delete "${task.title}"?`, [
            { text: "Cancel", style: "cancel" },
            {
              text: "Delete",
              style: "destructive",
              onPress: () => {
                removeTask.mutate();
              },
            },
          ]);
        }}
      />
    </>
  );
}

export function TaskDetailScreen({ projectId, taskId }: { projectId?: string; taskId?: string }) {
  return (
    <ScreenContainer title="Task Details">
      {projectId && taskId ? (
        <TaskDetailBody projectId={projectId} taskId={taskId} />
      ) : (
        <ScreenState message="Invalid task link." error />
      )}
    </ScreenContainer>
  );
}

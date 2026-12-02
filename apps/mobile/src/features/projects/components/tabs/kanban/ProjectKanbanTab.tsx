import { Priority, TaskStatus } from "@repo/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { Badge, BadgeTone, SegmentedControl } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { taskStatusColors } from "@/constants/theme";
import { updateTask, type ApiPhase, type ApiTask } from "../../../services/planning";
import { CreateTaskSheet } from "../tasks/CreateTaskSheet";

const COLUMNS: readonly { value: TaskStatus; label: string }[] = [
  { value: TaskStatus.Todo, label: "Todo" },
  { value: TaskStatus.InProgress, label: "Doing" },
  { value: TaskStatus.InReview, label: "Review" },
  { value: TaskStatus.Completed, label: "Done" },
];

function MoveChips({
  currentStatus,
  onMove,
}: {
  currentStatus: TaskStatus;
  onMove: (next: TaskStatus) => void;
}) {
  return (
    <View className="mt-1.5 flex-row flex-wrap gap-1.5 border-t border-border pt-2">
      {COLUMNS.filter((c) => c.value !== currentStatus).map((col) => (
        <Pressable
          key={col.value}
          className="rounded-lg border px-2 py-1"
          style={{
            backgroundColor: taskStatusColors[col.value].background,
            borderColor: taskStatusColors[col.value].border,
          }}
          onPress={() => {
            onMove(col.value);
          }}
        >
          <Text
            className="text-xs font-semibold"
            style={{ color: taskStatusColors[col.value].foreground }}
          >
            {`Move → ${col.label}`}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function ProjectKanbanTab({
  projectId,
  projectName,
  phases,
  tasks,
  canEdit,
}: {
  projectId: string;
  projectName: string;
  phases: ApiPhase[];
  tasks: ApiTask[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<TaskStatus>(TaskStatus.Todo);
  const [adding, setAdding] = useState(false);

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: ["projects", "plan", projectId] });
  }

  const moveTask = useMutation({
    mutationFn: ({ taskId, nextStatus }: { taskId: string; nextStatus: TaskStatus }) =>
      updateTask(projectId, taskId, { status: nextStatus }),
    onSuccess: invalidate,
    onError: (err) => {
      Alert.alert("Could not move task", err.message);
    },
  });

  const columnTasks = tasks
    .filter((t) => t.status === status)
    .sort((a, b) => a.position - b.position);

  return (
    <View className="gap-4">
      <SegmentedControl value={status} onChange={setStatus} options={COLUMNS} />

      {canEdit ? (
        <Button
          title={adding ? "Cancel" : "+ Add task to column"}
          secondary={adding}
          onPress={() => {
            setAdding((v) => !v);
          }}
        />
      ) : null}

      {adding ? (
        <CreateTaskSheet
          projectId={projectId}
          projectName={projectName}
          phases={phases}
          defaultPhaseId={null}
          defaultStatus={status}
          onClose={() => {
            setAdding(false);
          }}
        />
      ) : null}

      {columnTasks.length === 0 ? (
        <Card>
          <Text className="text-center text-[13px] text-muted-foreground">
            No tasks in this column.
          </Text>
        </Card>
      ) : (
        columnTasks.map((task) => (
          <Card key={task.id}>
            <Pressable
              onPress={() => {
                router.push({
                  pathname: "/projects/[projectId]/tasks/[taskId]",
                  params: { projectId, taskId: task.id },
                });
              }}
            >
              <Text className="text-[15px] font-semibold text-foreground">{task.title}</Text>
              <View className="mt-1.5 flex-row items-center gap-2">
                <Badge
                  label={task.priority}
                  tone={task.priority === Priority.Urgent ? BadgeTone.Error : BadgeTone.Neutral}
                />
                {task.dueDate ? (
                  <Text className="text-xs text-muted-foreground">{task.dueDate}</Text>
                ) : null}
              </View>
            </Pressable>
            {canEdit ? (
              <MoveChips
                currentStatus={task.status}
                onMove={(nextStatus) => {
                  moveTask.mutate({ taskId: task.id, nextStatus });
                }}
              />
            ) : null}
          </Card>
        ))
      )}
    </View>
  );
}

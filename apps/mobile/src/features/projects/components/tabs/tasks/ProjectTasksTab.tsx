import { TaskStatus } from "@repo/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, View } from "react-native";
import DraggableFlatList, {
  ScaleDecorator,
  type RenderItemParams,
} from "react-native-draggable-flatlist";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { TextField } from "@/components/ui/TextField";
import { usePlanReorder } from "../../../hooks/usePlanReorder";
import { usePlanTabMutations } from "../../../hooks/usePlanTabMutations";
import {
  createPhase,
  type ApiDependency,
  type ApiPhase,
  type ApiTask,
} from "../../../services/planning";
import {
  buildTaskMoveGroups,
  buildTaskStepGroups,
  sortedPhases as sortPhases,
  tasksInPhase,
} from "../../../task-ordering";
import { CreateTaskSheet } from "./CreateTaskSheet";
import { MoveTaskSheet } from "./MoveTaskSheet";
import { PlanPhaseCard } from "./PlanPhaseCard";

function getBlockedTaskIds(tasks: ApiTask[], dependencies: ApiDependency[]) {
  const taskStatusMap = new Map(tasks.map((t) => [t.id, t.status]));
  return new Set(
    dependencies
      .filter((d) => taskStatusMap.get(d.dependsOnTaskId) !== TaskStatus.Completed)
      .map((d) => d.taskId),
  );
}

function AddPhaseCard({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [phaseName, setPhaseName] = useState("");
  const addPhase = useMutation({
    mutationFn: () => createPhase(projectId, { name: phaseName.trim() }),
    onSuccess: () => {
      setPhaseName("");
      onClose();
      void queryClient.invalidateQueries({ queryKey: ["projects", "plan", projectId] });
    },
    onError: (err) => {
      Alert.alert("Could not create phase", err.message);
    },
  });

  return (
    <Card>
      <TextField
        label="Phase name"
        placeholder="e.g. Launch"
        value={phaseName}
        onChangeText={setPhaseName}
      />
      <View className="flex-row gap-2">
        <View className="flex-1">
          <Button
            title={addPhase.isPending ? "Creating…" : "Create phase"}
            disabled={addPhase.isPending || !phaseName.trim()}
            onPress={() => {
              addPhase.mutate();
            }}
          />
        </View>
        <View className="flex-1">
          <Button title="Cancel" secondary onPress={onClose} />
        </View>
      </View>
    </Card>
  );
}

function PlanFooter({
  projectId,
  canEdit,
  hasPhases,
  unassigned,
  blockedTaskIds,
  showAddPhase,
  onShowAddPhase,
  onStartAddTask,
  onStepTask,
  onMoveTask,
}: {
  projectId: string;
  canEdit: boolean;
  hasPhases: boolean;
  unassigned: ApiTask[];
  blockedTaskIds: Set<string>;
  showAddPhase: boolean;
  onShowAddPhase: (show: boolean) => void;
  onStartAddTask: (phaseId: string | null) => void;
  onStepTask: (task: ApiTask, direction: -1 | 1) => void;
  onMoveTask: (task: ApiTask) => void;
}) {
  return (
    <View className="gap-3.5 pb-3.5">
      {unassigned.length > 0 || !hasPhases ? (
        <PlanPhaseCard
          projectId={projectId}
          phase={null}
          tasks={unassigned}
          blockedTaskIds={blockedTaskIds}
          canEdit={canEdit}
          onStartAdd={() => {
            onStartAddTask(null);
          }}
          onStepTask={onStepTask}
          onMoveTask={onMoveTask}
        />
      ) : null}

      {canEdit && showAddPhase ? (
        <AddPhaseCard
          projectId={projectId}
          onClose={() => {
            onShowAddPhase(false);
          }}
        />
      ) : null}
      {canEdit && !showAddPhase ? (
        <Button
          title="+ Add phase"
          secondary
          onPress={() => {
            onShowAddPhase(true);
          }}
        />
      ) : null}
    </View>
  );
}

function confirmDeletePhase(phase: ApiPhase, onConfirm: (phaseId: string) => void) {
  Alert.alert("Delete phase", `Delete "${phase.name}"?`, [
    { text: "Cancel", style: "cancel" },
    {
      text: "Delete",
      style: "destructive",
      onPress: () => {
        onConfirm(phase.id);
      },
    },
  ]);
}

export function ProjectTasksTab({
  projectId,
  projectName,
  phases,
  tasks,
  dependencies,
  canEdit,
}: {
  projectId: string;
  projectName: string;
  phases: ApiPhase[];
  tasks: ApiTask[];
  dependencies: ApiDependency[];
  canEdit: boolean;
}) {
  const reorder = usePlanReorder(projectId);
  const [showAddPhase, setShowAddPhase] = useState(false);
  const [creatingIn, setCreatingIn] = useState<{ phaseId: string | null } | null>(null);
  const [movingTask, setMovingTask] = useState<ApiTask | null>(null);

  const { removePhase } = usePlanTabMutations(projectId);

  const blockedTaskIds = getBlockedTaskIds(tasks, dependencies);
  const orderedPhases = sortPhases(phases);
  const unassigned = tasksInPhase(tasks, null);

  // Persist only once the drag is released, and only when the order actually changed
  const handlePhaseDragEnd = ({ data }: { data: ApiPhase[] }) => {
    const next = data.map((phase) => phase.id);
    if (next.join(",") === orderedPhases.map((phase) => phase.id).join(",")) return;
    reorder.mutate({ type: "phases", phaseIds: next });
  };

  const stepTask = (task: ApiTask, direction: -1 | 1) => {
    const groups = buildTaskStepGroups(tasks, task.id, direction);
    if (groups.length > 0) reorder.mutate({ type: "tasks", groups });
  };

  const moveTaskToPhase = (phaseId: string | null) => {
    if (!movingTask) return;
    const groups = buildTaskMoveGroups(tasks, movingTask.id, phaseId);
    setMovingTask(null);
    if (groups.length > 0) reorder.mutate({ type: "tasks", groups });
  };

  const footer = (
    <PlanFooter
      projectId={projectId}
      canEdit={canEdit}
      hasPhases={orderedPhases.length > 0}
      unassigned={unassigned}
      blockedTaskIds={blockedTaskIds}
      showAddPhase={showAddPhase}
      onShowAddPhase={setShowAddPhase}
      onStartAddTask={(phaseId) => {
        setCreatingIn({ phaseId });
      }}
      onStepTask={stepTask}
      onMoveTask={setMovingTask}
    />
  );

  return (
    <View className="flex-1">
      <DraggableFlatList
        containerStyle={{ flex: 1 }}
        style={{ flex: 1 }}
        data={orderedPhases}
        keyExtractor={(phase) => phase.id}
        scrollEnabled
        nestedScrollEnabled
        activationDistance={4}
        onDragEnd={handlePhaseDragEnd}
        ListFooterComponent={footer}
        renderItem={({ item, drag, isActive }: RenderItemParams<ApiPhase>) => {
          const phaseTasks = tasksInPhase(tasks, item.id);
          return (
            <ScaleDecorator>
              <PlanPhaseCard
                projectId={projectId}
                phase={item}
                tasks={phaseTasks}
                blockedTaskIds={blockedTaskIds}
                canEdit={canEdit}
                isActive={isActive}
                onDrag={canEdit ? drag : undefined}
                onStartAdd={() => {
                  setCreatingIn({ phaseId: item.id });
                }}
                onDeletePhase={() => {
                  confirmDeletePhase(item, (phaseId) => {
                    removePhase.mutate(phaseId);
                  });
                }}
                onStepTask={stepTask}
                onMoveTask={setMovingTask}
              />
            </ScaleDecorator>
          );
        }}
      />
      {creatingIn ? (
        <CreateTaskSheet
          projectId={projectId}
          projectName={projectName}
          phases={orderedPhases}
          defaultPhaseId={creatingIn.phaseId}
          onClose={() => {
            setCreatingIn(null);
          }}
        />
      ) : null}
      {movingTask ? (
        <MoveTaskSheet
          visible
          taskTitle={movingTask.title}
          phases={orderedPhases}
          currentPhaseId={movingTask.phaseId ?? null}
          onSelect={moveTaskToPhase}
          onClose={() => {
            setMovingTask(null);
          }}
        />
      ) : null}
    </View>
  );
}

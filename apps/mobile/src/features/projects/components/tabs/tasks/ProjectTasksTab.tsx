import { TaskStatus } from "@repo/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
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

function getValidOrderedPhases(phases: ApiPhase[]) {
  return sortPhases(phases).filter((phase) => typeof phase.id === "string" && phase.id.length > 0);
}

function getPhaseKey(phase: ApiPhase) {
  return phase.id || `phase-${String(phase.position)}-${phase.name}`;
}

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

function PlanHeader({
  phaseCount,
  doneCount,
  totalCount,
  progressPct,
  canEdit,
  onAddPhase,
}: {
  phaseCount: number;
  doneCount: number;
  totalCount: number;
  progressPct: number;
  canEdit: boolean;
  onAddPhase: () => void;
}) {
  return (
    <View className="mb-4 gap-3.5">
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1">
          <Text className="text-[22px] font-bold text-foreground">Project Plan</Text>
          <Text className="mt-0.5 text-[13px] text-muted-foreground">
            {phaseCount} {phaseCount === 1 ? "phase" : "phases"} · {doneCount} of {totalCount}{" "}
            {totalCount === 1 ? "task" : "tasks"} done
          </Text>
        </View>
        {canEdit ? (
          <Pressable
            onPress={onAddPhase}
            accessibilityRole="button"
            accessibilityLabel="Add phase"
            className="rounded-xl bg-primary px-4 py-2.5"
          >
            <Text className="text-[14px] font-semibold text-primary-foreground">+ Phase</Text>
          </Pressable>
        ) : null}
      </View>

      <View className="rounded-[14px] border border-border bg-card px-4 py-3.5">
        <Text className="mb-2.5 text-[14px] font-semibold text-foreground">Overall progress</Text>
        <View className="h-1.5 w-full overflow-hidden rounded-full bg-border">
          <View
            className="h-full rounded-full bg-[#118A54]"
            style={{ width: `${String(progressPct)}%` as `${number}%` }}
          />
        </View>
      </View>
    </View>
  );
}

function PlanModals({
  projectId,
  projectName,
  orderedPhases,
  creatingIn,
  movingTask,
  onCloseCreate,
  onSelectMovePhase,
  onCloseMove,
}: {
  projectId: string;
  projectName: string;
  orderedPhases: ApiPhase[];
  creatingIn: { phaseId: string | null } | null;
  movingTask: ApiTask | null;
  onCloseCreate: () => void;
  onSelectMovePhase: (phaseId: string | null) => void;
  onCloseMove: () => void;
}) {
  return (
    <>
      {creatingIn ? (
        <CreateTaskSheet
          projectId={projectId}
          projectName={projectName}
          phases={orderedPhases}
          defaultPhaseId={creatingIn.phaseId}
          onClose={onCloseCreate}
        />
      ) : null}
      {movingTask ? (
        <MoveTaskSheet
          visible
          taskTitle={movingTask.title}
          phases={orderedPhases}
          currentPhaseId={movingTask.phaseId ?? null}
          onSelect={onSelectMovePhase}
          onClose={onCloseMove}
        />
      ) : null}
    </>
  );
}

function PhaseListItem({
  item,
  index,
  orderedPhasesLength,
  unassignedLength,
  projectId,
  tasks,
  blockedTaskIds,
  canEdit,
  isActive,
  drag,
  isQuickAdding,
  onStartAdd,
  onQuickAddTask,
  onToggleTask,
  onStepPhase,
  onDeletePhase,
  onStepTask,
  onMoveTask,
}: {
  item: ApiPhase;
  index: number;
  orderedPhasesLength: number;
  unassignedLength: number;
  projectId: string;
  tasks: ApiTask[];
  blockedTaskIds: Set<string>;
  canEdit: boolean;
  isActive: boolean;
  drag: () => void;
  isQuickAdding: boolean;
  onStartAdd: () => void;
  onQuickAddTask: (title: string) => void;
  onToggleTask: (task: ApiTask, completed: boolean) => void;
  onStepPhase: (direction: -1 | 1) => void;
  onDeletePhase: () => void;
  onStepTask: (task: ApiTask, direction: -1 | 1) => void;
  onMoveTask: (task: ApiTask) => void;
}) {
  return (
    <ScaleDecorator>
      <PlanPhaseCard
        projectId={projectId}
        phase={item}
        phaseNumber={index + 1}
        isFirstPhase={index === 0}
        isLastPhase={index === orderedPhasesLength - 1 && unassignedLength === 0}
        tasks={tasksInPhase(tasks, item.id)}
        blockedTaskIds={blockedTaskIds}
        canEdit={canEdit}
        isActive={isActive}
        onDrag={canEdit ? drag : undefined}
        onStartAdd={onStartAdd}
        onQuickAddTask={onQuickAddTask}
        isQuickAdding={isQuickAdding}
        onToggleTask={onToggleTask}
        onStepPhase={onStepPhase}
        onDeletePhase={onDeletePhase}
        onStepTask={onStepTask}
        onMoveTask={onMoveTask}
      />
    </ScaleDecorator>
  );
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
  const { removePhase, toggleTaskStatus, quickCreateTask } = usePlanTabMutations(projectId);
  const { blockedTaskIds, orderedPhases, unassigned, doneCount, progressPct } =
    getTaskTabDerivedState(phases, tasks, dependencies);
  return (
    <View className="flex-1">
      <DraggableFlatList
        containerStyle={{ flex: 1 }}
        style={{ flex: 1 }}
        data={orderedPhases}
        keyExtractor={getPhaseKey}
        scrollEnabled
        nestedScrollEnabled
        activationDistance={4}
        onDragEnd={phaseDragEndHandler(orderedPhases, reorder)}
        ListHeaderComponent={
          <ProjectPlanHeader
            phaseCount={orderedPhases.length}
            doneCount={doneCount}
            totalCount={tasks.length}
            progressPct={progressPct}
            canEdit={canEdit}
            onAddPhase={() => {
              setShowAddPhase(true);
            }}
          />
        }
        ListFooterComponent={
          <ProjectPlanFooter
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
            onStepTask={(task, direction) => {
              reorderTask(task, direction, tasks, reorder);
            }}
            onMoveTask={setMovingTask}
          />
        }
        renderItem={({ item, drag, isActive, getIndex }: RenderItemParams<ApiPhase>) => (
          <PhaseListItem
            item={item}
            index={getIndex() ?? 0}
            orderedPhasesLength={orderedPhases.length}
            unassignedLength={unassigned.length}
            projectId={projectId}
            tasks={tasks}
            blockedTaskIds={blockedTaskIds}
            canEdit={canEdit}
            isActive={isActive}
            drag={drag}
            isQuickAdding={quickCreateTask.isPending}
            onStartAdd={() => {
              setCreatingIn({ phaseId: item.id });
            }}
            onQuickAddTask={(title) => {
              quickCreateTask.mutate({ title, phaseId: item.id });
            }}
            onToggleTask={(task, completed) => {
              toggleTaskStatus.mutate({ taskId: task.id, completed });
            }}
            onStepPhase={(direction) => {
              reorderPhase(item.id, direction, orderedPhases, reorder);
            }}
            onDeletePhase={() => {
              confirmDeletePhase(item, (id) => {
                removePhase.mutate(id);
              });
            }}
            onStepTask={(task, direction) => {
              reorderTask(task, direction, tasks, reorder);
            }}
            onMoveTask={setMovingTask}
          />
        )}
      />
      <PlanModals
        projectId={projectId}
        projectName={projectName}
        orderedPhases={orderedPhases}
        creatingIn={creatingIn}
        movingTask={movingTask}
        onCloseCreate={() => {
          setCreatingIn(null);
        }}
        onSelectMovePhase={(phaseId) => {
          moveTask({ movingTask, phaseId, tasks, clearMovingTask: setMovingTask, reorder });
        }}
        onCloseMove={() => {
          setMovingTask(null);
        }}
      />
    </View>
  );
}

function ProjectPlanFooter({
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
    <PlanFooter
      projectId={projectId}
      canEdit={canEdit}
      hasPhases={hasPhases}
      unassigned={unassigned}
      blockedTaskIds={blockedTaskIds}
      showAddPhase={showAddPhase}
      onShowAddPhase={onShowAddPhase}
      onStartAddTask={onStartAddTask}
      onStepTask={onStepTask}
      onMoveTask={onMoveTask}
    />
  );
}

type ReorderMutation = ReturnType<typeof usePlanReorder>;

function phaseDragEndHandler(current: ApiPhase[], reorder: ReorderMutation) {
  return ({ data }: { data: ApiPhase[] }) => {
    persistPhaseOrder(data, current, reorder);
  };
}

function ProjectPlanHeader(props: {
  phaseCount: number;
  doneCount: number;
  totalCount: number;
  progressPct: number;
  canEdit: boolean;
  onAddPhase: () => void;
}) {
  return <PlanHeader {...props} />;
}

function getTaskTabDerivedState(
  phases: ApiPhase[],
  tasks: ApiTask[],
  dependencies: ApiDependency[],
) {
  const doneCount = tasks.filter((task) => task.status === TaskStatus.Completed).length;
  return {
    blockedTaskIds: getBlockedTaskIds(tasks, dependencies),
    orderedPhases: getValidOrderedPhases(phases),
    unassigned: tasksInPhase(tasks, null),
    doneCount,
    progressPct: tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0,
  };
}

function persistPhaseOrder(data: ApiPhase[], current: ApiPhase[], reorder: ReorderMutation) {
  const phaseIds = data.map((phase) => phase.id);
  if (phaseIds.join(",") !== current.map((phase) => phase.id).join(",")) {
    reorder.mutate({ type: "phases", phaseIds });
  }
}

function reorderPhase(
  phaseId: string,
  direction: -1 | 1,
  phases: ApiPhase[],
  reorder: ReorderMutation,
) {
  const index = phases.findIndex((phase) => phase.id === phaseId);
  const targetIndex = index + direction;
  if (index < 0 || targetIndex < 0 || targetIndex >= phases.length) return;
  const next = [...phases];
  const [moved] = next.splice(index, 1);
  next.splice(targetIndex, 0, moved);
  reorder.mutate({ type: "phases", phaseIds: next.map((phase) => phase.id) });
}

function reorderTask(task: ApiTask, direction: -1 | 1, tasks: ApiTask[], reorder: ReorderMutation) {
  const groups = buildTaskStepGroups(tasks, task.id, direction);
  if (groups.length > 0) reorder.mutate({ type: "tasks", groups });
}

function moveTask(input: {
  movingTask: ApiTask | null;
  phaseId: string | null;
  tasks: ApiTask[];
  clearMovingTask: (task: ApiTask | null) => void;
  reorder: ReorderMutation;
}) {
  const { movingTask, phaseId, tasks, clearMovingTask, reorder } = input;
  if (!movingTask) return;
  const groups = buildTaskMoveGroups(tasks, movingTask.id, phaseId);
  clearMovingTask(null);
  if (groups.length > 0) reorder.mutate({ type: "tasks", groups });
}

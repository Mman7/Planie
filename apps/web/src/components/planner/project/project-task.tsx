import { useMemo, useState } from "react";
import { GripVertical, Plus } from "lucide-react";
import { arrayMove, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Kanban,
  KanbanBoard,
  KanbanColumn,
  KanbanColumnContent,
  KanbanOverlay,
  type KanbanCommitMeta,
} from "@/components/reui/kanban";
import { TaskStatus } from "@repo/shared";
import type { Project, Task, UpdatePhasePayload, UpdateTaskPayload } from "@/lib/planner-types";
import { phaseColors, SectionTitle } from "../view-common";
import { PhaseGroup, TaskRow } from "./phase-group";

const UNASSIGNED_GROUP = ":unassigned";
const FIXED_GROUPS = [UNASSIGNED_GROUP];
type TaskGroups = Record<string, Task[]>;

function groupTasks(project: Project): TaskGroups {
  const entries = project.phases.map((phase) => [phase.id, phase.tasks] as const);
  return Object.fromEntries(
    [...entries, [UNASSIGNED_GROUP, project.unassignedTasks] as const].map(([id, tasks]) => [
      id,
      tasks.toSorted((left, right) => left.position - right.position),
    ]),
  );
}

function phaseMoveUpdates(groups: TaskGroups, move: KanbanCommitMeta<Task>) {
  return [...new Set([move.activeContainer, move.overContainer])].flatMap((group) => {
    const phaseId = group === UNASSIGNED_GROUP ? null : group;
    return groups[group].flatMap((task, position) => {
      if (task.phaseId === phaseId && task.position === position) return [];
      return [{ task, input: { phaseId, position } }];
    });
  });
}

export function TaskContent({
  project,
  allTasks,
  onToggle,
  onSelectTask,
  onDelete,
  onUpdateTask,
  onRefresh,
  onAddTaskInPhase,
  onUpdatePhase,
  onReorderPhases,
  onDeletePhase,
  currentUserId,
}: {
  project: Project;
  allTasks: Task[];
  onToggle: (task: Task) => Promise<void>;
  onSelectTask: (task: Task) => void;
  onDelete: (task: Task) => Promise<void>;
  onUpdateTask: (task: Task, input: UpdateTaskPayload) => Promise<void>;
  onRefresh: () => Promise<void>;
  onAddTaskInPhase: (phaseId: string | null) => void;
  onUpdatePhase: (phaseId: string, input: UpdatePhasePayload) => Promise<void>;
  onReorderPhases: (phaseIds: string[]) => Promise<void>;
  onDeletePhase: (phaseId: string) => Promise<void>;
  currentUserId?: string;
}) {
  const loadedGroups = useMemo(() => groupTasks(project), [project]);
  const [preview, setPreview] = useState<{ source: TaskGroups; groups: TaskGroups }>();
  const [saving, setSaving] = useState(false);
  const groups =
    preview && (preview.source === loadedGroups || saving) ? preview.groups : loadedGroups;
  const phaseById = new Map(project.phases.map((phase) => [phase.id, phase]));
  const orderedPhases = Object.keys(groups).flatMap((id) => {
    const phase = phaseById.get(id);
    return phase ? [phase] : [];
  });

  const savePhaseOrder = async (ids: string[]) => {
    if (saving) return;
    setSaving(true);
    try {
      await onReorderPhases(ids);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to save the phase order.");
    } finally {
      setSaving(false);
      setPreview(undefined);
    }
  };

  const saveTaskMove = async (next: TaskGroups, move: KanbanCommitMeta<Task>) => {
    if (saving) return;
    setSaving(true);
    setPreview({ source: loadedGroups, groups: next });
    const updates = phaseMoveUpdates(next, move);
    try {
      const results = await Promise.allSettled(
        updates.map(({ task, input }) => onUpdateTask(task, input)),
      );
      if (results.some((result) => result.status === "rejected")) {
        await onRefresh();
        toast.error("Unable to save the full task move. The list reflects the saved order.");
      }
    } catch {
      toast.error("Unable to reload the task order. Refresh the page to check the saved order.");
    } finally {
      setSaving(false);
      setPreview(undefined);
    }
  };

  const movePhase = (phaseId: string, direction: -1 | 1) => {
    const index = orderedPhases.findIndex((item) => item.id === phaseId);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= orderedPhases.length) return;
    void savePhaseOrder(
      arrayMove(
        orderedPhases.map(({ id }) => id),
        index,
        targetIndex,
      ),
    );
  };

  const doneTasks = allTasks.filter((t) => t.status === TaskStatus.Completed).length;
  const progressPct = allTasks.length > 0 ? Math.round((doneTasks / allTasks.length) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="rounded-[14px] border border-[#e3ddef] bg-white px-5 py-4">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-sm font-semibold text-foreground">Overall progress</span>
          <span className="text-xs text-muted-foreground">
            {doneTasks} of {allTasks.length} tasks done
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#eceaf4]">
          <div
            className="h-full rounded-full bg-[#118A54] transition-all"
            style={{ width: `${String(progressPct)}%` }}
          />
        </div>
      </div>

      <Kanban
      value={groups}
      onValueChange={(next) => {
        if (!saving) setPreview({ source: loadedGroups, groups: next });
      }}
      getItemValue={(task) => task.id}
      restoreOnCancel
      fixedColumnIds={FIXED_GROUPS}
      onValueCommit={(next, move) => {
        if (move.kind === "column") {
          void savePhaseOrder(Object.keys(next).filter((id) => id !== UNASSIGNED_GROUP));
          return;
        }
        void saveTaskMove(next, move);
      }}
    >
      <KanbanBoard
        sortingStrategy={verticalListSortingStrategy}
        className="auto-rows-auto grid-cols-1 gap-6 sm:grid-cols-1"
      >
        {orderedPhases.map((phase, index) => (
          <KanbanColumn
            key={phase.id}
            value={phase.id}
            role="group"
            aria-label={phase.name}
            className="relative data-[dragging=true]:opacity-100 [&[data-dragging=true]>section]:rounded-2xl [&[data-dragging=true]>section]:shadow-lg"
          >
            <PhaseGroup
              phase={{ ...phase, tasks: groups[phase.id] ?? phase.tasks }}
              phaseNumber={index + 1}
              project={project}
              allTasks={allTasks}
              isFirst={index === 0}
              isLast={index === orderedPhases.length - 1}
              onMoveUp={() => {
                movePhase(phase.id, -1);
              }}
              onMoveDown={() => {
                movePhase(phase.id, 1);
              }}
              onAddTask={() => {
                onAddTaskInPhase(phase.id);
              }}
              onToggle={onToggle}
              onSelectTask={onSelectTask}
              onDelete={onDelete}
              onUpdatePhase={onUpdatePhase}
              onDeletePhase={onDeletePhase}
              currentUserId={currentUserId}
            />
          </KanbanColumn>
        ))}
        <UnassignedTasksSection
          tasks={groups[UNASSIGNED_GROUP]}
          project={project}
          allTasks={allTasks}
          onAddTask={() => {
            onAddTaskInPhase(null);
          }}
          onToggle={onToggle}
          onSelectTask={onSelectTask}
          onDelete={onDelete}
          currentUserId={currentUserId}
        />
      </KanbanBoard>
      <KanbanOverlay only="item">
        {({ value }) => {
          const task = allTasks.find(({ id }) => id === value);
          return (
            task && (
              <div
                aria-hidden="true"
                className="flex items-center gap-3 rounded-xl border border-primary/35 bg-card px-5 py-4 text-sm font-medium shadow-lg"
              >
                <GripVertical className="size-4 text-muted-foreground" />
                <span className="truncate">{task.name}</span>
              </div>
            )
          );
        }}
      </KanbanOverlay>
    </Kanban>
    </div>
  );
}

function UnassignedTasksSection({
  tasks,
  project,
  allTasks,
  onAddTask,
  onToggle,
  onSelectTask,
  onDelete,
  currentUserId,
}: {
  tasks: Task[];
  project: Project;
  allTasks: Task[];
  onAddTask: () => void;
  onToggle: (task: Task) => Promise<void>;
  onSelectTask: (task: Task) => void;
  onDelete: (task: Task) => Promise<void>;
  currentUserId?: string;
}) {
  return (
    <KanbanColumn value={UNASSIGNED_GROUP} role="group" aria-label="Unassigned Tasks">
      <div className="flex items-center justify-between">
        <SectionTitle count={`${String(tasks.length)} tasks`}>
          <span
            className="mr-2 inline-block size-2 rounded-full align-middle"
            style={{ backgroundColor: phaseColors.pink }}
          />
          Unassigned Tasks
        </SectionTitle>
        <Button variant="ghost" size="sm" onClick={onAddTask}>
          <Plus size={14} />
          Add task
        </Button>
      </div>
      <KanbanColumnContent
        value={UNASSIGNED_GROUP}
        className="gap-0 divide-y divide-border overflow-hidden rounded-lg border border-[#e2e4ec] bg-white"
      >
        {tasks.map((task) => (
          <TaskRow
            key={task.id}
            task={task}
            project={project}
            allTasks={allTasks}
            onToggle={onToggle}
            onSelectTask={onSelectTask}
            onDelete={onDelete}
            currentUserId={currentUserId}
          />
        ))}
        {tasks.length === 0 && (
          <p className="px-4 py-3 text-xs text-[#8b8c9d]">
            No unassigned tasks. Tasks without a phase appear here.
          </p>
        )}
      </KanbanColumnContent>
    </KanbanColumn>
  );
}

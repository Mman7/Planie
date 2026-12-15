import { useState } from "react";
import { AlertTriangle, ChevronDown, GripVertical, MoreHorizontal } from "lucide-react";
import { isTaskBlocked } from "@repo/scheduling-engine";
import { format, parseISO } from "date-fns";
import { PhaseStatus, Priority, TaskStatus, isTaskOutsidePhaseDates } from "@repo/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import {
  KanbanColumnContent,
  KanbanColumnHandle,
  KanbanItem,
  KanbanItemHandle,
} from "@/components/reui/kanban";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { Phase, Project, Task, UpdatePhasePayload } from "@/lib/planner-types";
import { cn, phaseStatusClasses, phaseStatusLabels, priorityLabels } from "../view-common";
import { PhaseFormDialog } from "./phase-dialogs";
import { TimelineIndicator } from "./timeline-indicator";

export function PhaseGroup({
  phase,
  phaseNumber,
  project,
  allTasks,
  isFirst,
  isLast,
  onMoveUp,
  onMoveDown,
  onAddTask,
  onToggle,
  onSelectTask,
  onDelete,
  onUpdatePhase,
  onDeletePhase,
  currentUserId,
}: {
  phase: Phase;
  phaseNumber?: number;
  project: Project;
  allTasks: Task[];
  isFirst: boolean;
  isLast: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onAddTask: () => void;
  onToggle: (task: Task) => Promise<void>;
  onSelectTask: (task: Task) => void;
  onDelete: (task: Task) => Promise<void>;
  onUpdatePhase: (phaseId: string, input: UpdatePhasePayload) => Promise<void>;
  onDeletePhase: (phaseId: string) => Promise<void>;
  currentUserId?: string;
}) {
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [expanded, setExpanded] = useState(phase.status !== PhaseStatus.Completed);

  return (
    <section className="flex items-stretch">
      <TimelineIndicator phaseNumber={phaseNumber} status={phase.status} isLast={isLast} />
      <div className="flex-1 overflow-hidden rounded-2xl border border-[#e3ddef] bg-white">
        <PhaseHeader
          phase={phase}
          canDrag={!isFirst || !isLast}
          expanded={expanded}
          onExpand={() => {
            setExpanded((value) => !value);
          }}
          isFirst={isFirst}
          isLast={isLast}
          onMoveUp={onMoveUp}
          onMoveDown={onMoveDown}
          onAddTask={onAddTask}
          onToggleHold={() => {
            void onUpdatePhase(phase.id, { isOnHold: !phase.isOnHold });
          }}
          onEdit={() => {
            setEditOpen(true);
          }}
          onDelete={() => {
            setDeleteOpen(true);
          }}
        />
        {expanded && (
          <PhaseTaskList
            phase={phase}
            project={project}
            allTasks={allTasks}
            onToggle={onToggle}
            onSelectTask={onSelectTask}
            onDelete={onDelete}
            currentUserId={currentUserId}
          />
        )}
      </div>
      <PhaseDialogs
        phase={phase}
        deleteOpen={deleteOpen}
        editOpen={editOpen}
        setDeleteOpen={setDeleteOpen}
        setEditOpen={setEditOpen}
        onDeletePhase={onDeletePhase}
        onUpdatePhase={onUpdatePhase}
      />
    </section>
  );
}

function PhaseTaskList({
  phase,
  project,
  allTasks,
  onToggle,
  onSelectTask,
  onDelete,
  currentUserId,
}: {
  phase: Phase;
  project: Project;
  allTasks: Task[];
  onToggle: (task: Task) => Promise<void>;
  onSelectTask: (task: Task) => void;
  onDelete: (task: Task) => Promise<void>;
  currentUserId?: string;
}) {
  return (
    <KanbanColumnContent
      value={phase.id}
      id={`phase-tasks-${phase.id}`}
      className="gap-0 divide-y divide-border border-t border-[#eee9f3]"
    >
      {phase.tasks.map((task) => (
        <TaskRow
          key={task.id}
          task={task}
          phase={phase}
          project={project}
          allTasks={allTasks}
          onToggle={onToggle}
          onSelectTask={onSelectTask}
          onDelete={onDelete}
          currentUserId={currentUserId}
        />
      ))}
      {phase.tasks.length === 0 && (
        <p className="px-4 py-3 text-xs text-[#8b8c9d]">No tasks in this phase yet.</p>
      )}
    </KanbanColumnContent>
  );
}

function PhaseDialogs({
  phase,
  deleteOpen,
  editOpen,
  setDeleteOpen,
  setEditOpen,
  onDeletePhase,
  onUpdatePhase,
}: {
  phase: Phase;
  deleteOpen: boolean;
  editOpen: boolean;
  setDeleteOpen: (open: boolean) => void;
  setEditOpen: (open: boolean) => void;
  onDeletePhase: (phaseId: string) => Promise<void>;
  onUpdatePhase: (phaseId: string, input: UpdatePhasePayload) => Promise<void>;
}) {
  return (
    <>
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${phase.name}?`}
        description="This phase will be deleted, but its tasks will be preserved as Unassigned Tasks."
        onConfirm={async () => {
          await onDeletePhase(phase.id);
        }}
      />
      {editOpen && (
        <PhaseFormDialog
          title="Edit phase"
          submitLabel="Save changes"
          initialPhase={phase}
          onClose={() => {
            setEditOpen(false);
          }}
          onSubmit={async (input) => {
            await onUpdatePhase(phase.id, input);
          }}
        />
      )}
    </>
  );
}

interface PhaseHeaderProps {
  phase: Phase;
  canDrag: boolean;
  expanded: boolean;
  onExpand: () => void;
  isFirst: boolean;
  isLast: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onAddTask: () => void;
  onToggleHold: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

function phaseDates(phase: Phase) {
  const dates = [phase.startDate, phase.dueDate].filter((date): date is string => Boolean(date));
  return [...new Set(dates)].map((date) => format(parseISO(date), "MMM d")).join(" – ");
}

function PhaseHeader({ phase, canDrag, expanded, onExpand, ...actions }: PhaseHeaderProps) {
  const completed = phase.tasks.filter((task) => task.status === TaskStatus.Completed).length;
  const metadata = [phase.description, phaseDates(phase)].filter(Boolean).join(" · ");
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-3 sm:px-5 sm:py-4">
      <div className="flex min-w-0 flex-[1_1_15rem] items-center gap-2 sm:gap-3">
        {canDrag && (
          <KanbanColumnHandle
            render={<button type="button" />}
            aria-label={`Drag phase ${phase.name}`}
            className="grid size-11 shrink-0 touch-none place-items-center rounded-lg text-muted-foreground opacity-100 hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <GripVertical className="size-4" />
          </KanbanColumnHandle>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onExpand}
          aria-expanded={expanded}
          aria-controls={`phase-tasks-${phase.id}`}
          aria-label={`${expanded ? "Collapse" : "Expand"} ${phase.name}`}
        >
          <ChevronDown className={cn("transition-transform", !expanded && "-rotate-90")} />
        </Button>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className="font-semibold break-words">{phase.name}</h2>
            <Badge className={cn("font-medium", phaseStatusClasses[phase.status])}>
              {phaseStatusLabels[phase.status]}
            </Badge>
          </div>
          {metadata && <p className="mt-0.5 text-xs text-[#6b637d]">{metadata}</p>}
        </div>
      </div>
      <div className="ml-9 flex items-center gap-2 text-xs text-[#6b637d] sm:ml-0 sm:gap-3">
        <span className="whitespace-nowrap">
          {completed} of {phase.tasks.length}
        </span>
        <Progress
          value={phase.progress}
          aria-label={`${phase.name} progress`}
          className={cn(
            "hidden w-16 sm:block lg:w-24 [&_[data-slot=progress-track]]:bg-[#ebe6f1]",
            phase.status === PhaseStatus.Completed &&
              "[&_[data-slot=progress-indicator]]:bg-emerald-800",
          )}
        />
        {expanded && (
          <Button variant="outline" size="sm" onClick={actions.onAddTask} className="bg-white">
            Add task
          </Button>
        )}
        <PhaseMenu phase={phase} {...actions} />
      </div>
    </header>
  );
}

function PhaseMenu({
  phase,
  isFirst,
  isLast,
  onAddTask,
  onToggleHold,
  onMoveUp,
  onMoveDown,
  onEdit,
  onDelete,
}: Omit<PhaseHeaderProps, "expanded" | "onExpand" | "canDrag">) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={`Actions for ${phase.name}`}
          />
        }
      >
        <MoreHorizontal />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuItem onClick={onAddTask}>Add task</DropdownMenuItem>
        <DropdownMenuItem onClick={onEdit}>Edit phase</DropdownMenuItem>
        <DropdownMenuItem onClick={onToggleHold}>
          {phase.isOnHold ? "Resume phase" : "Put phase on hold"}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={isFirst} onClick={onMoveUp}>
          Move up
        </DropdownMenuItem>
        <DropdownMenuItem disabled={isLast} onClick={onMoveDown}>
          Move down
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={onDelete}>
          Delete phase
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const PRIORITY_DOT = {
  [Priority.Low]: "bg-emerald-700",
  [Priority.Medium]: "bg-amber-700",
  [Priority.High]: "bg-orange-700",
  [Priority.Urgent]: "bg-red-700",
};

export function TaskRow({
  task,
  phase,
  project,
  allTasks,
  onToggle,
  onSelectTask,
  onDelete,
  currentUserId,
}: {
  task: Task;
  phase?: Phase;
  project: Project;
  allTasks: Task[];
  onToggle: (task: Task) => Promise<void>;
  onSelectTask: (task: Task) => void;
  onDelete: (task: Task) => Promise<void>;
  currentUserId?: string;
}) {
  const [deleteOpen, setDeleteOpen] = useState(false);
  const blocked = isTaskBlocked(task, project.dependencies, allTasks);
  const outsideDates = phase ? isTaskOutsidePhaseDates(task, phase) : false;
  const isCompleted = task.status === TaskStatus.Completed;

  return (
    <KanbanItem
      value={task.id}
      role="presentation"
      tabIndex={-1}
      aria-roledescription={undefined}
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-3 py-1.5 md:grid-cols-[minmax(0,1fr)_auto_auto] md:px-5"
    >
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <KanbanItemHandle
          render={<button type="button" />}
          className="grid size-11 shrink-0 touch-none place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          aria-label={`Drag ${task.name}`}
        >
          <GripVertical className="size-4" />
        </KanbanItemHandle>
        <Checkbox
          aria-label={`Mark ${task.name} ${isCompleted ? "incomplete" : "complete"}`}
          checked={isCompleted}
          className={blocked ? "bg-gray-200 opacity-60" : ""}
          disabled={blocked}
          onCheckedChange={() => {
            void onToggle(task);
          }}
        />
        <button
          type="button"
          onClick={() => {
            onSelectTask(task);
          }}
          className={cn(
            "truncate text-left text-sm hover:underline",
            isCompleted && "text-[#858698] line-through",
            task.status === TaskStatus.Cancelled && "text-[#9b9cad] line-through",
          )}
        >
          {task.name}
        </button>
      </div>
      <div className="col-span-2 row-start-2 ml-15 flex flex-wrap items-center gap-3 text-xs text-[#6b637d] md:col-span-1 md:row-start-auto md:ml-0">
        <TaskRowIndicators blocked={blocked} outsideDates={outsideDates} />
        <span className="inline-flex min-w-15 items-center gap-1.5">
          <span className={cn("size-1.5 shrink-0 rounded-full", PRIORITY_DOT[task.priority])} />
          {priorityLabels[task.priority]}
        </span>
        <span className="min-w-12 text-right">
          {task.dueDate
            ? format(parseISO(task.dueDate), "MMM d")
            : task.assignee || getAssigneeLabel(task.assigneeId, currentUserId)}
        </span>
      </div>
      <TaskRowActions
        name={task.name}
        onEdit={() => {
          onSelectTask(task);
        }}
        onDelete={() => {
          setDeleteOpen(true);
        }}
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${task.name}?`}
        description="This task and its dependencies will be permanently deleted."
        onConfirm={() => onDelete(task)}
      />
    </KanbanItem>
  );
}

function TaskRowIndicators({ blocked, outsideDates }: { blocked: boolean; outsideDates: boolean }) {
  return (
    <div className="flex items-center gap-1.5 empty:hidden">
      {blocked && (
        <Badge
          className="bg-[#fbf2df] text-[10px] text-[#a7803d]"
          title="Blocked by incomplete prerequisites"
        >
          Blocked
        </Badge>
      )}
      {outsideDates && (
        <span title="Task dates fall outside phase date range" className="text-[#a7803d]">
          <AlertTriangle size={14} />
        </span>
      )}
    </div>
  );
}

function TaskRowActions({
  name,
  onEdit,
  onDelete,
}: {
  name: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <span className="col-start-2 row-start-1 md:col-start-auto md:row-start-auto">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Actions for ${name}`}
            />
          }
        >
          <MoreHorizontal />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-36">
          <DropdownMenuItem onClick={onEdit}>Task details</DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={onDelete}>
            Delete task
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  onConfirm,
  confirmLabel = "Delete",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  onConfirm: () => Promise<void>;
  confirmLabel?: string;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() => {
              void onConfirm().then(() => {
                onOpenChange(false);
              });
            }}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function getAssigneeLabel(assigneeId: string | null, currentUserId: string | undefined) {
  if (!assigneeId) return "Unassigned";
  if (assigneeId === currentUserId) return "You";
  return "Assigned";
}

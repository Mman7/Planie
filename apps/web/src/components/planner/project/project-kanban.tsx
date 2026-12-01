"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import {
  AlertTriangle,
  ArrowDownWideNarrow,
  ChevronDown,
  CircleCheck,
  CircleSlash,
  GripVertical,
  ListFilter,
  Plus,
  Search,
} from "lucide-react";
import { isTaskBlocked } from "@repo/scheduling-engine";
import { Priority, TaskStatus } from "@repo/shared";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Kanban,
  KanbanBoard,
  KanbanColumn,
  KanbanColumnContent,
  KanbanItem,
  KanbanItemHandle,
  KanbanOverlay,
  type KanbanCommitMeta,
} from "@/components/reui/kanban";
import type { CurrentUser } from "@/lib/auth";
import type { Project, Task, UpdateTaskPayload } from "@/lib/planner-types";
import { cn, priorityLabels, taskStatusLabels } from "../view-common";
import { useClientToday } from "@/hooks/useClientToday";

const BOARD_STATUSES = [
  TaskStatus.Todo,
  TaskStatus.InProgress,
  TaskStatus.InReview,
  TaskStatus.Completed,
  TaskStatus.Cancelled,
] as const;

const PRIORITY_COLORS: Record<Priority, string> = {
  [Priority.Low]: "bg-emerald-600",
  [Priority.Medium]: "bg-amber-600",
  [Priority.High]: "bg-orange-600",
  [Priority.Urgent]: "bg-red-700",
};

const CLOSED_CARD_STYLES: Partial<
  Record<TaskStatus, { surface: string; badge: string; icon: typeof CircleCheck }>
> = {
  [TaskStatus.Completed]: {
    surface: "border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/40",
    badge: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-200",
    icon: CircleCheck,
  },
  [TaskStatus.Cancelled]: {
    surface: "border-dashed bg-muted/50",
    badge: "bg-muted text-muted-foreground",
    icon: CircleSlash,
  },
};

type KanbanColumns = Record<string, Task[]>;

export type BoardFilters = {
  search: string;
  priority: Priority | "ALL";
  phaseId: string;
  todoOrder: "manual" | "unblocked";
};

export const DEFAULT_BOARD_FILTERS: BoardFilters = {
  search: "",
  priority: "ALL",
  phaseId: "ALL",
  todoOrder: "manual",
};

function isPriority(value: string): value is Priority {
  const priorities: string[] = [Priority.Low, Priority.Medium, Priority.High, Priority.Urgent];
  return priorities.includes(value);
}

function isBoardStatus(value: string): value is TaskStatus {
  const statuses: readonly string[] = BOARD_STATUSES;
  return statuses.includes(value);
}

function compareTaskDueDates(left: Task, right: Task) {
  if (left.dueDate === right.dueDate) return 0;
  if (!left.dueDate) return 1;
  if (!right.dueDate) return -1;
  return left.dueDate.localeCompare(right.dueDate);
}

function getColumns(
  tasks: Task[],
  filters: BoardFilters,
  dependencies: Project["dependencies"],
): KanbanColumns {
  const search = filters.search.trim().toLowerCase();
  const filtered = tasks.filter((task) => {
    const matchesSearch = task.name.toLowerCase().includes(search);
    const matchesPriority = filters.priority === "ALL" || task.priority === filters.priority;
    const matchesPhase =
      filters.phaseId === "ALL" ||
      (filters.phaseId === "UNASSIGNED" ? task.phaseId === null : task.phaseId === filters.phaseId);
    return matchesSearch && matchesPriority && matchesPhase;
  });

  const groups: KanbanColumns = Object.fromEntries(
    BOARD_STATUSES.map((status) => [
      status,
      filtered
        .filter((task) => task.status === status)
        .sort((left, right) => left.position - right.position),
    ]),
  );
  if (filters.todoOrder === "unblocked") {
    groups[TaskStatus.Todo] = groups[TaskStatus.Todo]
      .filter((task) => !isTaskBlocked(task, dependencies, tasks))
      .sort(compareTaskDueDates);
  }
  return groups;
}

async function commitKanbanMove(
  nextBoard: KanbanColumns,
  previousBoard: KanbanColumns,
  onUpdateTask: (task: Task, input: UpdateTaskPayload) => Promise<void>,
  onRollback: (board: KanbanColumns) => void,
) {
  const previousTasks = Object.values(previousBoard).flat();
  const previousById = new Map(previousTasks.map((task) => [task.id, task]));
  const updates = BOARD_STATUSES.flatMap((status) =>
    nextBoard[status].flatMap((task, position) => {
      const previous = previousById.get(task.id);
      if (!previous || (previous.status === status && previous.position === position)) {
        return [];
      }
      return [{ task: previous, input: { status, position } }];
    }),
  );

  try {
    await Promise.all(updates.map(({ task, input }) => onUpdateTask(task, input)));
  } catch (error) {
    onRollback(previousBoard);
    toast.error(error instanceof Error ? error.message : "Unable to save task movement");
  }
}

function hasFilteredOrder(filters: BoardFilters, move: KanbanCommitMeta<Task>) {
  const touchesTodo = [move.activeContainer, move.overContainer].includes(TaskStatus.Todo);
  return Boolean(
    filters.search.trim() ||
    activeFilterCount(filters) ||
    (touchesTodo && filters.todoOrder !== "manual"),
  );
}

async function commitFilteredMove(
  move: KanbanCommitMeta<Task>,
  tasks: Task[],
  onUpdateTask: (task: Task, input: UpdateTaskPayload) => Promise<void>,
  onRollback: (board: KanbanColumns) => void,
) {
  onRollback(move.previousValue);
  if (move.activeContainer === move.overContainer) return;
  const status = move.overContainer;
  const task = tasks.find(({ id }) => id === move.event.active.id);
  if (!isBoardStatus(status) || !task) return;
  const position = tasks
    .filter((item) => item.status === status)
    .reduce((next, item) => Math.max(next, item.position + 1), 0);
  try {
    await onUpdateTask(task, { status, position });
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Unable to save task movement");
  }
}

export function ProjectKanban({
  filters,
  project,
  tasks,
  currentUser,
  onSelectTask,
  highlightedTaskId,
  highlightRequest,
  onAddTask,
  onUpdateTask,
  onTodoOrderChange,
}: {
  filters: BoardFilters;
  project: Project;
  tasks: Task[];
  currentUser: CurrentUser | null;
  onSelectTask?: (task: Task) => void;
  highlightedTaskId: string | null;
  highlightRequest: number;
  onAddTask?: (status: TaskStatus) => void;
  onUpdateTask?: (task: Task, input: UpdateTaskPayload) => Promise<void>;
  onTodoOrderChange: (order: BoardFilters["todoOrder"]) => void;
}) {
  const derivedColumns = useMemo(
    () => getColumns(tasks, filters, project.dependencies),
    [tasks, filters, project.dependencies],
  );
  const [boardDraft, setBoardDraft] = useState<{ source: KanbanColumns; columns: KanbanColumns }>();
  const board = boardDraft?.source === derivedColumns ? boardDraft.columns : derivedColumns;
  const setBoard = (columns: KanbanColumns) => {
    setBoardDraft({ source: derivedColumns, columns });
  };
  const [expiredHighlightKey, setExpiredHighlightKey] = useState<string | null>(null);
  const today = useClientToday();
  const boardRef = useRef<HTMLElement>(null);
  const highlightKey = highlightedTaskId?.concat(":", highlightRequest.toString());
  const visibleHighlightKey =
    highlightKey !== expiredHighlightKey && containsTask(board, highlightedTaskId)
      ? highlightKey
      : undefined;

  useEffect(() => {
    if (!visibleHighlightKey) return;
    const card = boardRef.current?.querySelector('[data-highlighted="true"]');
    if (!card) return;
    card.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    const timeoutId = window.setTimeout(() => {
      setExpiredHighlightKey(visibleHighlightKey);
    }, 1000);
    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [visibleHighlightKey]);

  return (
    <section
      ref={boardRef}
      className="flex min-h-0 min-w-0 flex-1 flex-col"
      aria-label={`${project.name} task board`}
    >
      <Kanban
        value={board}
        onValueChange={setBoard}
        getItemValue={(task) => task.id}
        restoreOnCancel
        onValueCommit={(nextBoard, meta) => {
          if (!onUpdateTask) return;
          if (hasFilteredOrder(filters, meta)) {
            void commitFilteredMove(meta, tasks, onUpdateTask, setBoard);
            return;
          }
          void commitKanbanMove(nextBoard, meta.previousValue, onUpdateTask, setBoard);
        }}
        role="region"
        aria-label="Task status columns"
        tabIndex={0}
        className="relative isolate min-h-0 max-w-full flex-1 overflow-auto overscroll-contain rounded-lg pb-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <KanbanBoard className="auto-cols-[min(17rem,86%)] grid-flow-col grid-cols-none grid-rows-[auto] items-start gap-x-4 sm:auto-cols-[max(15rem,calc((100%-1rem)/2))] sm:grid-cols-none lg:auto-cols-[max(15rem,calc((100%-2rem)/3))]">
          {BOARD_STATUSES.map((status) => (
            <KanbanColumn
              key={status}
              value={status}
              role="group"
              aria-label={taskStatusLabels[status]}
              className="min-w-0"
            >
              <div className="mb-1 flex min-h-11 items-center justify-between gap-2">
                <div className="flex shrink-0 items-baseline gap-2 pl-1">
                  <h2 className="text-sm font-semibold">{taskStatusLabels[status]}</h2>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {board[status].length}
                    <span className="sr-only"> tasks</span>
                  </span>
                </div>
                {status === TaskStatus.Todo && (
                  <TodoOrderMenu value={filters.todoOrder} onChange={onTodoOrderChange} />
                )}
                {onAddTask && (
                  <Button
                    variant="ghost"
                    size="icon-xl"
                    className="text-muted-foreground"
                    title={`Add task to ${taskStatusLabels[status]}`}
                    aria-label={`Add task to ${taskStatusLabels[status]}`}
                    onClick={() => {
                      onAddTask(status);
                    }}
                  >
                    <Plus size={16} />
                  </Button>
                )}
              </div>
              <KanbanColumnContent value={status} className="min-h-20 gap-3">
                {board[status].map((task) => (
                  <KanbanTaskCard
                    key={task.id}
                    task={task}
                    project={project}
                    allTasks={tasks}
                    currentUser={currentUser}
                    today={today}
                    isHighlighted={Boolean(visibleHighlightKey) && highlightedTaskId === task.id}
                    onSelect={onSelectTask}
                  />
                ))}
                {board[status].length === 0 && (
                  <p className="grid min-h-20 place-items-center rounded-xl border border-dashed border-border px-3 text-center text-sm text-muted-foreground">
                    {emptyColumnLabel(filters, status)}
                  </p>
                )}
              </KanbanColumnContent>
            </KanbanColumn>
          ))}
        </KanbanBoard>
        <KanbanOverlay>
          {({ value }) => {
            const task = tasks.find((item) => item.id === value);
            return task ? (
              <KanbanTaskCard
                task={task}
                project={project}
                allTasks={tasks}
                currentUser={currentUser}
                today={today}
                isPreview
              />
            ) : null;
          }}
        </KanbanOverlay>
      </Kanban>
    </section>
  );
}

function containsTask(board: KanbanColumns, taskId: string | null) {
  return (
    taskId !== null && Object.values(board).some((tasks) => tasks.some(({ id }) => id === taskId))
  );
}

function TodoOrderMenu({
  value,
  onChange,
}: {
  value: BoardFilters["todoOrder"];
  onChange: (value: BoardFilters["todoOrder"]) => void;
}) {
  const unblocked = value === "unblocked";
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            size="lg"
            aria-label={`To do task order: ${unblocked ? "Unblocked, earliest due" : "Manual order"}`}
            className={cn(
              "ml-auto gap-1.5 rounded-lg bg-card px-2.5 text-xs text-muted-foreground",
              unblocked && "border-primary/20 bg-accent text-primary",
            )}
          />
        }
      >
        <ArrowDownWideNarrow aria-hidden="true" className="size-3.5" />
        {unblocked ? "Unblocked" : "Order"}
        <ChevronDown aria-hidden="true" className="size-3" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={6} className="w-52 animate-none! p-1.5">
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next) => {
            onChange(next === "unblocked" ? "unblocked" : "manual");
          }}
        >
          <DropdownMenuRadioItem value="manual" closeOnClick className="min-h-10 pl-2.5">
            Manual order
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="unblocked" closeOnClick className="min-h-10 pl-2.5">
            Unblocked · earliest due
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function activeFilterCount(filters: BoardFilters) {
  return Number(filters.priority !== "ALL") + Number(filters.phaseId !== "ALL");
}

function emptyColumnLabel(filters: BoardFilters, status: TaskStatus) {
  return filters.search.trim() ||
    activeFilterCount(filters) ||
    (status === TaskStatus.Todo && filters.todoOrder !== "manual")
    ? "No matching tasks"
    : "Nothing here yet";
}

export function KanbanToolbar({
  filters,
  phases,
  onChange,
}: {
  filters: BoardFilters;
  phases: Project["phases"];
  onChange: (filters: BoardFilters) => void;
}) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const applied = activeFilterCount(filters);
  const fieldClass =
    "h-11 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring";
  const priorities = [
    { value: "ALL", label: "All priorities" },
    ...Object.values(Priority).map((value) => ({ value, label: priorityLabels[value] })),
  ];
  const phaseOptions = [
    { value: "ALL", label: "All phases" },
    { value: "UNASSIGNED", label: "Unassigned" },
    ...phases.map((phase) => ({ value: phase.id, label: phase.name })),
  ];

  return (
    <>
      <div className="flex min-w-0 basis-full items-center gap-2 sm:ml-auto sm:basis-auto">
        <div className="relative min-w-0 flex-1 sm:w-52">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filters.search}
            onChange={(event) => {
              onChange({ ...filters, search: event.target.value });
            }}
            placeholder="Search tasks"
            aria-label="Search tasks"
            className="h-11 rounded-xl bg-background pl-9"
          />
        </div>
        <Button
          variant="outline"
          size="xl"
          aria-expanded={filtersOpen}
          aria-controls="board-filters"
          onClick={() => {
            setFiltersOpen((open) => !open);
          }}
        >
          <ListFilter />
          Filter{applied > 0 && <span aria-label="Active filters">{applied}</span>}
        </Button>
      </div>
      {filtersOpen && (
        <section
          id="board-filters"
          aria-label="Filter tasks"
          className="flex min-w-0 basis-full flex-wrap items-end gap-3 rounded-lg border border-border bg-card p-3"
        >
          <label className="grid min-w-32 flex-1 gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">Priority</span>
            <select
              className={fieldClass}
              value={filters.priority}
              onChange={(event) => {
                const value = event.target.value;
                onChange({ ...filters, priority: isPriority(value) ? value : "ALL" });
              }}
            >
              {priorities.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid min-w-32 flex-1 gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">Phase</span>
            <select
              className={fieldClass}
              value={filters.phaseId}
              onChange={(event) => {
                onChange({ ...filters, phaseId: event.target.value });
              }}
            >
              {phaseOptions.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <Button
            variant="ghost"
            size="xl"
            disabled={applied === 0}
            onClick={() => {
              onChange({ ...filters, priority: "ALL", phaseId: "ALL" });
            }}
          >
            Clear filters
          </Button>
        </section>
      )}
    </>
  );
}

function KanbanTaskCard({
  task,
  project,
  allTasks,
  currentUser,
  today,
  isHighlighted,
  isPreview,
  onSelect,
}: {
  task: Task;
  project: Project;
  allTasks: Task[];
  currentUser: CurrentUser | null;
  today: string | null;
  isHighlighted?: boolean;
  isPreview?: boolean;
  onSelect?: (task: Task) => void;
}) {
  const phaseName = project.phases.find((phase) => phase.id === task.phaseId)?.name;
  const closedStyle = CLOSED_CARD_STYLES[task.status];
  const overdue = Boolean(today && task.dueDate && task.dueDate < today && !closedStyle);
  const blocked = isTaskBlocked(task, project.dependencies, allTasks);
  const title = (
    <span
      className={cn(task.status === TaskStatus.Cancelled && "text-muted-foreground line-through")}
    >
      {task.name}
    </span>
  );

  return (
    <KanbanItem
      value={task.id}
      role="presentation"
      tabIndex={-1}
      aria-roledescription={undefined}
      inert={isPreview}
    >
      <article
        data-highlighted={isHighlighted}
        className={cn(
          "relative min-w-0 rounded-xl border border-border bg-card px-4 py-3.5 transition-colors hover:border-primary/35 focus-within:border-primary/50",
          closedStyle?.surface,
          isHighlighted &&
            "border-primary bg-accent ring-2 ring-primary/35 dark:border-primary dark:bg-accent",
        )}
      >
        <ClosedTaskBadge status={task.status} />
        <h3 className={cn("text-sm font-medium wrap-break-word", onSelect && "pr-8")}>
          {onSelect ? (
            <button
              type="button"
              className="w-full cursor-pointer text-left wrap-break-word outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
              onClick={() => {
                onSelect(task);
              }}
            >
              {title}
            </button>
          ) : (
            title
          )}
        </h3>
        {onSelect && (
          <KanbanItemHandle
            render={<button type="button" />}
            className="absolute top-0.5 right-0.5 z-10 grid size-11 touch-none place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            aria-label={`Drag ${task.name}`}
          >
            <GripVertical className="size-4" />
          </KanbanItemHandle>
        )}
        <TaskCardMeta task={task} blocked={blocked} overdue={overdue} />
        <div className="mt-1 flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground empty:hidden">
          {phaseName && <span className="min-w-0 wrap-break-word">{phaseName}</span>}
          {task.assignee && task.assignee !== currentUser?.name && (
            <span className="min-w-0 wrap-break-word">Assigned to {task.assignee}</span>
          )}
        </div>
      </article>
    </KanbanItem>
  );
}

function ClosedTaskBadge({ status }: { status: TaskStatus }) {
  const style = CLOSED_CARD_STYLES[status];
  if (!style) return null;
  const Icon = style.icon;

  return (
    <span
      className={cn(
        "mb-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
        style.badge,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {taskStatusLabels[status]}
    </span>
  );
}

function TaskCardMeta({
  task,
  blocked,
  overdue,
}: {
  task: Task;
  blocked: boolean;
  overdue: boolean;
}) {
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <span className="inline-flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className={cn("size-2 rounded-full", PRIORITY_COLORS[task.priority])}
        />
        {priorityLabels[task.priority]}
      </span>
      {task.dueDate && (
        <time
          dateTime={task.dueDate}
          className={cn("text-muted-foreground", overdue && "font-medium text-destructive")}
        >
          {overdue ? "Overdue" : "Due"} {format(parseISO(task.dueDate), "MMM d")}
        </time>
      )}
      {blocked && (
        <span className="inline-flex items-center gap-1 text-amber-800">
          <AlertTriangle aria-hidden="true" className="size-3" /> Blocked
        </span>
      )}
    </div>
  );
}

import { ProjectAssigneeSelect } from "./ProjectAssigneeSelect";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState, type ReactNode } from "react";
import { useForm, useWatch, type UseFormSetValue } from "react-hook-form";
import { format, parseISO } from "date-fns";
import { TaskComments } from "./TaskComments";
import { TaskLabels } from "./TaskLabels";
import { TaskTimeEntries } from "./TaskTimeEntries";
import { AlertTriangle, ChevronRight, Lock, Plus, X } from "lucide-react";
import { getBlockingTaskIds, isTaskBlocked, validateTaskDependency } from "@repo/scheduling-engine";
import { Priority, TaskStatus, isTaskOutsidePhaseDates } from "@repo/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { CurrentUser } from "@/lib/auth";
import {
  getAllProjectTasks,
  type Project,
  type Task,
  type UpdateTaskPayload,
} from "@/lib/planner-types";
import { cn, priorityLabels, statusClasses, taskStatusLabels } from "../view-common";
import {
  buildUpdateTaskPayload,
  NO_PHASE_VALUE,
  UNASSIGNED_USER,
  updateTaskFormSchema,
  type UpdateTaskFormValues,
} from "@/lib/planner-form";

function getInitialDetailsForm(task: Task): UpdateTaskFormValues {
  return {
    title: task.name,
    description: task.description ?? "",
    phaseId: task.phaseId ?? NO_PHASE_VALUE,
    status: task.status,
    priority: task.priority,
    assigneeId: task.assigneeId ?? UNASSIGNED_USER,
    startDate: task.startDate ?? "",
    dueDate: task.dueDate ?? "",
    estimatedMinutes: task.estimatedMinutes !== null ? String(task.estimatedMinutes) : "",
  };
}

function mergeWatchedDetailsForm(
  watched: Partial<UpdateTaskFormValues>,
  defaults: UpdateTaskFormValues,
): UpdateTaskFormValues {
  return {
    title: watched.title ?? defaults.title,
    description: watched.description ?? defaults.description,
    phaseId: watched.phaseId ?? defaults.phaseId,
    status: watched.status ?? defaults.status,
    priority: watched.priority ?? defaults.priority,
    assigneeId: watched.assigneeId ?? defaults.assigneeId,
    startDate: watched.startDate ?? defaults.startDate,
    dueDate: watched.dueDate ?? defaults.dueDate,
    estimatedMinutes: watched.estimatedMinutes ?? defaults.estimatedMinutes,
  };
}

function applyDetailsFormPatch(
  setValue: UseFormSetValue<UpdateTaskFormValues>,
  patch: Partial<UpdateTaskFormValues>,
) {
  for (const [key, value] of Object.entries(patch)) {
    setValue(key as keyof UpdateTaskFormValues, value as never, { shouldValidate: true });
  }
}

function hasOutsidePhaseDateWarning(
  form: UpdateTaskFormValues,
  phase: Project["phases"][number] | undefined,
) {
  return (
    Boolean(phase) &&
    isTaskOutsidePhaseDates(
      { startDate: form.startDate || null, dueDate: form.dueDate || null },
      phase ?? { startDate: null, dueDate: null },
    )
  );
}

export function TaskDetailsDialog({
  task,
  project,
  currentUser,
  onClose,
  onSave,
  onAddDependency,
  onRemoveDependency,
  onNavigateToTask,
}: {
  task: Task;
  project: Project;
  currentUser: CurrentUser | null;
  onClose: () => void;
  onSave: (task: Task, input: UpdateTaskPayload) => Promise<void>;
  onAddDependency: (taskId: string, dependsOnTaskId: string) => Promise<void>;
  onRemoveDependency: (taskId: string, dependsOnTaskId: string) => Promise<void>;
  onNavigateToTask: (taskId: string) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const initialForm = getInitialDetailsForm(task);
  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<UpdateTaskFormValues>({
    resolver: zodResolver(updateTaskFormSchema),
    defaultValues: initialForm,
  });
  const form = mergeWatchedDetailsForm(useWatch({ control }), initialForm);
  const allTasks = getAllProjectTasks(project);
  const blocked = isTaskBlocked(task, project.dependencies, allTasks);
  const currentPhase = project.phases.find((phase) => phase.id === form.phaseId);
  const displayError = error ?? Object.values(errors)[0]?.message;
  const outsidePhaseWarning = hasOutsidePhaseDateWarning(form, currentPhase);
  const patchForm = (patch: Partial<UpdateTaskFormValues>) => {
    applyDetailsFormPatch(setValue, patch);
  };
  const handleSave = handleSubmit(async (values) => {
    setError(null);
    try {
      await onSave(task, buildUpdateTaskPayload(values));
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save task");
    }
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] min-h-[min(40rem,calc(100dvh-2rem))] grid-rows-[minmax(0,1fr)_auto] gap-0 overflow-hidden rounded-2xl bg-white p-0 shadow-2xl sm:max-w-120">
        <div className="min-h-0 overflow-y-auto px-4 pt-6 pb-3 sm:px-6">
          <TaskDetailsHeader project={project} form={form} blocked={blocked} onPatch={patchForm} />
          <div className="my-3 space-y-1.5">
            <TaskStatusPriorityRow form={form} onPatch={patchForm} />
            <ProjectAssigneeSelect
              compact
              projectId={project.id}
              currentUser={currentUser}
              value={form.assigneeId}
              onChange={(assigneeId) => {
                patchForm({ assigneeId });
              }}
            />
            <TaskSection title="Schedule" summary={scheduleSummary(form)} subtle>
              <TaskPhaseField form={form} project={project} onPatch={patchForm} />
              <TaskDateRow
                form={form}
                outsidePhaseWarning={outsidePhaseWarning}
                onPatch={patchForm}
              />
            </TaskSection>
          </div>
          <div className="divide-y divide-[#ece7f2] border-y border-[#ece7f2]">
            <TaskSection title="Depends on" summary={dependencySummary(task, project, allTasks)}>
              <TaskDependenciesSection
                task={task}
                project={project}
                allTasks={allTasks}
                onAddDependency={onAddDependency}
                onRemoveDependency={onRemoveDependency}
                onNavigateToTask={onNavigateToTask}
                onError={setError}
              />
            </TaskSection>
            <TaskSection title="Labels">
              <TaskLabels projectId={project.id} taskId={task.id} />
            </TaskSection>
            <TaskSection title="Time log">
              <TaskTimeEntries projectId={project.id} taskId={task.id} userId={currentUser?.id} />
            </TaskSection>
            <TaskSection title="Comments">
              <TaskComments taskId={task.id} projectId={project.id} userId={currentUser?.id} />
            </TaskSection>
          </div>
          {displayError && (
            <p className="mt-2 text-sm text-red-700" role="alert">
              {displayError}
            </p>
          )}
        </div>
        <TaskDetailsFooter
          saving={isSubmitting}
          valid={Boolean(form.title.trim())}
          onCancel={onClose}
          onSave={handleSave}
        />
      </DialogContent>
    </Dialog>
  );
}

function TaskDetailsFooter({
  saving,
  valid,
  onCancel,
  onSave,
}: {
  saving: boolean;
  valid: boolean;
  onCancel: () => void;
  onSave: () => Promise<void>;
}) {
  return (
    <DialogFooter className="m-0 flex-row flex-wrap justify-end border-[#ece7f2] bg-white px-4 py-3 sm:px-6">
      <Button variant="outline" onClick={onCancel} className="h-10 bg-white px-4">
        Cancel
      </Button>
      <Button
        disabled={!valid || saving}
        onClick={() => {
          void onSave();
        }}
        className="h-10 px-4"
      >
        {saving ? "Saving…" : "Save changes"}
      </Button>
    </DialogFooter>
  );
}

interface TaskSectionProps {
  title: string;
  summary?: string;
  subtle?: boolean;
  children: ReactNode;
}

function TaskSection({ title, summary, subtle, children }: TaskSectionProps) {
  const [visited, setVisited] = useState(false);
  return (
    <details
      className="group/task-section"
      onToggle={(event) => {
        if (event.currentTarget.open) setVisited(true);
      }}
    >
      <summary
        className={cn(
          "grid cursor-pointer list-none items-center gap-2 rounded focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden",
          subtle
            ? "min-h-8 grid-cols-[5.75rem_minmax(0,1fr)_auto] text-xs"
            : "min-h-11 grid-cols-[auto_minmax(0,1fr)_auto] text-sm",
        )}
      >
        <span className={subtle ? "text-[#6b637d]" : "font-medium"}>{title}</span>
        {summary ? (
          <span className={cn("truncate text-[#6b637d]", !subtle && "text-right")}>{summary}</span>
        ) : (
          <span />
        )}
        <ChevronRight
          aria-hidden="true"
          className="size-4 text-[#6b637d] group-open/task-section:rotate-90"
        />
      </summary>
      {visited && <div className="space-y-2 pb-3">{children}</div>}
    </details>
  );
}

function scheduleSummary(form: UpdateTaskFormValues) {
  const dates = [...new Set([form.startDate, form.dueDate].filter(Boolean))].map((date) =>
    format(parseISO(date), "MMM d"),
  );
  const minutes = Number(form.estimatedMinutes);
  const estimate = minutes > 0 ? formatEstimate(minutes) : "";
  return [dates.join(" → "), estimate].filter(Boolean).join(" · ") || "Not scheduled";
}

function formatEstimate(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return [hours > 0 ? `${String(hours)}h` : "", remainder > 0 ? `${String(remainder)}m` : ""]
    .filter(Boolean)
    .join(" ");
}

function dependencySummary(task: Task, project: Project, allTasks: Task[]) {
  const ids = new Set(
    project.dependencies
      .filter((edge) => edge.taskId === task.id)
      .map((edge) => edge.dependsOnTaskId),
  );
  const names = allTasks.filter((item) => ids.has(item.id)).map((item) => item.name);
  return names.join(", ") || "None";
}

interface TaskHeaderProps {
  project: Project;
  form: UpdateTaskFormValues;
  blocked: boolean;
  onPatch: (patch: Partial<UpdateTaskFormValues>) => void;
}

function TaskDetailsHeader({ project, form, blocked, onPatch }: TaskHeaderProps) {
  const phase = project.phases.find((item) => item.id === form.phaseId);
  return (
    <DialogHeader className="gap-1.5 pr-8">
      <DialogTitle className="sr-only">{form.title || "Task details"}</DialogTitle>
      <DialogDescription className="truncate text-xs text-[#6b637d]">
        {project.name} / {phase?.name ?? "Unassigned"}
      </DialogDescription>
      <label>
        <span className="sr-only">Task title</span>
        <Input
          value={form.title}
          onChange={(event) => {
            onPatch({ title: event.target.value });
          }}
          className="h-auto rounded-md border-0 px-0 py-1 text-xl font-semibold tracking-tight shadow-none focus-visible:ring-1 md:text-xl"
        />
      </label>
      <label>
        <span className="sr-only">Task description</span>
        <Textarea
          value={form.description}
          placeholder="Add a description"
          onChange={(event) => {
            onPatch({ description: event.target.value });
          }}
          className="min-h-7 resize-y rounded-md border-0 px-0 py-0.5 text-sm text-[#6b637d] shadow-none focus-visible:ring-1"
        />
      </label>
      {blocked && (
        <Badge className="bg-[#fbefd9] text-[#815015]">
          <Lock className="mr-1 size-3" />
          Blocked
        </Badge>
      )}
    </DialogHeader>
  );
}

function TaskStatusPriorityRow({
  form,
  onPatch,
}: {
  form: UpdateTaskFormValues;
  onPatch: (patch: Partial<UpdateTaskFormValues>) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label className="grid grid-cols-[5.75rem_minmax(0,1fr)] items-center text-xs text-[#6b637d]">
        Status
        <Select
          value={form.status}
          onValueChange={(value) => {
            if (value) onPatch({ status: value });
          }}
        >
          <SelectTrigger
            aria-label="Status"
            className={cn(
              "h-8 w-fit rounded-full border-0 px-3 font-medium",
              statusClasses[form.status],
            )}
          >
            <SelectValue>{taskStatusLabels[form.status]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {Object.values(TaskStatus).map((item) => (
              <SelectItem key={item} value={item}>
                {taskStatusLabels[item]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      <label className="grid grid-cols-[5.75rem_minmax(0,1fr)] items-center text-xs text-[#6b637d]">
        Priority
        <Select
          value={form.priority}
          onValueChange={(value) => {
            if (value) onPatch({ priority: value });
          }}
        >
          <SelectTrigger
            aria-label="Priority"
            className="h-8 w-fit border-0 bg-transparent px-2 text-foreground shadow-none"
          >
            <SelectValue>{priorityLabels[form.priority]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {Object.values(Priority).map((item) => (
              <SelectItem key={item} value={item}>
                {priorityLabels[item]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
    </div>
  );
}

function TaskPhaseField({
  form,
  project,
  onPatch,
}: {
  form: UpdateTaskFormValues;
  project: Project;
  onPatch: (patch: Partial<UpdateTaskFormValues>) => void;
}) {
  const selectedPhase = project.phases.find((phase) => phase.id === form.phaseId);

  return (
    <label className="block text-sm font-medium">
      Phase
      <Select
        value={form.phaseId}
        onValueChange={(value) => {
          onPatch({ phaseId: value ?? NO_PHASE_VALUE });
        }}
      >
        <SelectTrigger className="mt-1.5 w-full">
          <SelectValue>{selectedPhase?.name ?? "Unassigned"}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_PHASE_VALUE}>Unassigned</SelectItem>
          {project.phases.map((phase) => (
            <SelectItem key={phase.id} value={phase.id}>
              {phase.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
}

function TaskDateRow({
  form,
  outsidePhaseWarning,
  onPatch,
}: {
  form: UpdateTaskFormValues;
  outsidePhaseWarning: boolean;
  onPatch: (patch: Partial<UpdateTaskFormValues>) => void;
}) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-xs font-medium text-[#5f6075]">
          Start date
          <DatePicker
            value={form.startDate}
            onChange={(value) => {
              onPatch({ startDate: value });
            }}
          />
        </label>
        <label className="block text-xs font-medium text-[#5f6075]">
          Due date
          <DatePicker
            value={form.dueDate}
            onChange={(value) => {
              onPatch({ dueDate: value });
            }}
          />
        </label>
        <label className="block text-xs font-medium text-[#5f6075]">
          Est. minutes
          <Input
            type="number"
            min={0}
            value={form.estimatedMinutes}
            onChange={(event) => {
              onPatch({ estimatedMinutes: event.target.value });
            }}
            className="mt-1.5"
          />
        </label>
      </div>
      {outsidePhaseWarning && (
        <p className="flex items-center gap-1.5 text-xs text-[#a7803d]">
          <AlertTriangle size={14} />
          Task dates fall outside its phase date range.
        </p>
      )}
    </>
  );
}

function TaskDependenciesSection({
  task,
  project,
  allTasks,
  onAddDependency,
  onRemoveDependency,
  onNavigateToTask,
  onError,
}: {
  task: Task;
  project: Project;
  allTasks: Task[];
  onAddDependency: (taskId: string, dependsOnTaskId: string) => Promise<void>;
  onRemoveDependency: (taskId: string, dependsOnTaskId: string) => Promise<void>;
  onNavigateToTask: (taskId: string) => void;
  onError: (msg: string | null) => void;
}) {
  const [newDepId, setNewDepId] = useState("");
  const blockingIds = new Set(getBlockingTaskIds(task.id, project.dependencies, allTasks));
  const taskDeps = project.dependencies.filter((dep) => dep.taskId === task.id);
  const candidatePrereqs = allTasks.filter((item) => item.id !== task.id);

  const handleAddDep = async () => {
    if (!newDepId) return;
    const validation = validateTaskDependency({
      taskId: task.id,
      dependsOnTaskId: newDepId,
      tasks: allTasks,
      existingDependencies: project.dependencies,
    });
    if (!validation.valid) {
      onError(validation.message ?? "Invalid dependency");
      return;
    }
    onError(null);
    try {
      await onAddDependency(task.id, newDepId);
      setNewDepId("");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to add dependency");
    }
  };

  return (
    <div>
      <div className="space-y-1.5">
        {taskDeps.map((dep) => {
          const prereq = allTasks.find((item) => item.id === dep.dependsOnTaskId);
          if (!prereq) return null;
          return (
            <DependencyItem
              key={dep.id}
              name={prereq.name}
              isBlocking={blockingIds.has(prereq.id)}
              onSelect={() => {
                onNavigateToTask(prereq.id);
              }}
              onRemove={() => {
                void onRemoveDependency(task.id, prereq.id);
              }}
            />
          );
        })}
        {taskDeps.length === 0 && <p className="text-xs text-[#8b8c9d]">No prerequisites.</p>}
      </div>
      <div className="mt-2 flex gap-2">
        <Select
          value={newDepId}
          onValueChange={(value) => {
            setNewDepId(value ?? "");
          }}
        >
          <SelectTrigger className="flex-1">
            <SelectValue placeholder="Add prerequisite task..." />
          </SelectTrigger>
          <SelectContent>
            {candidatePrereqs.map((item) => (
              <SelectItem key={item.id} value={item.id}>
                {item.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant="outline"
          size="sm"
          disabled={!newDepId}
          onClick={() => {
            void handleAddDep();
          }}
        >
          <Plus size={14} />
          Add
        </Button>
      </div>
    </div>
  );
}

function DependencyItem({
  name,
  isBlocking,
  onSelect,
  onRemove,
}: {
  name: string;
  isBlocking: boolean;
  onSelect: () => void;
  onRemove: () => void;
}) {
  return (
    <div
      className="flex cursor-pointer items-center justify-between rounded border border-[#e5e7ef] px-2.5 py-1.5 text-xs hover:bg-[#f7f8fb]"
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect();
        }
      }}
    >
      <span className="flex items-center gap-2">
        {name}
        {isBlocking && (
          <Badge className="bg-[#fbf2df] text-[10px] text-[#a7803d]">Incomplete</Badge>
        )}
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={(event) => {
          event.stopPropagation();
          onRemove();
        }}
        title="Remove dependency"
      >
        <X size={13} />
      </Button>
    </div>
  );
}

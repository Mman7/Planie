import { ProjectAssigneeSelect } from "./ProjectAssigneeSelect";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { AlertTriangle, ChevronDown, ChevronRight } from "lucide-react";
import { Priority, TaskStatus, isTaskOutsidePhaseDates } from "@repo/shared";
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
import type { CreateTaskPayload, Phase, Project } from "@/lib/planner-types";
import { priorityLabels, taskStatusLabels } from "../view-common";
import {
  buildCreateTaskPayload,
  createTaskFormSchema,
  NO_PHASE_VALUE,
  UNASSIGNED_USER,
  type CreateTaskFormValues,
} from "@/lib/planner-form";

function getInitialCreateForm({
  projects,
  defaultProjectId,
  defaultPhaseId,
  currentUserId,
  defaultStatus = TaskStatus.Todo,
}: {
  projects: Project[];
  defaultProjectId: string;
  defaultPhaseId?: string | null;
  currentUserId?: string;
  defaultStatus?: TaskStatus;
}): CreateTaskFormValues {
  return {
    projectId: defaultProjectId || (projects[0]?.id ?? ""),
    title: "",
    description: "",
    phaseId: defaultPhaseId ?? NO_PHASE_VALUE,
    priority: Priority.Medium,
    status: defaultStatus,
    assigneeId: currentUserId ?? UNASSIGNED_USER,
    startDate: "",
    dueDate: "",
    estimatedMinutes: "",
  };
}

function hasOutsidePhaseWarning(
  form: CreateTaskFormValues,
  selectedPhase: Project["phases"][number] | undefined,
) {
  return (
    Boolean(selectedPhase) &&
    isTaskOutsidePhaseDates(
      { startDate: form.startDate || null, dueDate: form.dueDate || null },
      selectedPhase ?? { startDate: null, dueDate: null },
    )
  );
}

export function CreateTaskDialog({
  projects,
  defaultProjectId,
  defaultPhaseId,
  defaultStatus = TaskStatus.Todo,
  currentUser,
  onClose,
  onCreate,
}: {
  projects: Project[];
  defaultProjectId: string;
  defaultPhaseId?: string | null;
  defaultStatus?: TaskStatus;
  currentUser: CurrentUser | null;
  onClose: () => void;
  onCreate: (projectId: string, input: CreateTaskPayload) => Promise<void>;
}) {
  const [showScheduling, setShowScheduling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CreateTaskFormValues>({
    resolver: zodResolver(createTaskFormSchema),
    defaultValues: getInitialCreateForm({
      projects,
      defaultProjectId,
      defaultPhaseId,
      currentUserId: currentUser?.id,
      defaultStatus,
    }),
  });
  const watchedForm = useWatch({ control });
  const form: CreateTaskFormValues = {
    projectId: (watchedForm.projectId ?? defaultProjectId) || (projects[0]?.id ?? ""),
    title: watchedForm.title ?? "",
    description: watchedForm.description ?? "",
    phaseId: watchedForm.phaseId ?? defaultPhaseId ?? NO_PHASE_VALUE,
    priority: watchedForm.priority ?? Priority.Medium,
    status: watchedForm.status ?? defaultStatus,
    assigneeId: watchedForm.assigneeId ?? currentUser?.id ?? UNASSIGNED_USER,
    startDate: watchedForm.startDate ?? "",
    dueDate: watchedForm.dueDate ?? "",
    estimatedMinutes: watchedForm.estimatedMinutes ?? "",
  };

  const phases = projects.find((item) => item.id === form.projectId)?.phases ?? [];
  const selectedPhase = phases.find((item) => item.id === form.phaseId);
  const outsidePhaseWarning = hasOutsidePhaseWarning(form, selectedPhase);

  const patchForm = (patch: Partial<CreateTaskFormValues>) => {
    for (const [key, value] of Object.entries(patch)) {
      setValue(key as keyof CreateTaskFormValues, value as never, { shouldValidate: true });
    }
  };

  const submit = async (values: CreateTaskFormValues) => {
    setError(null);
    try {
      await onCreate(values.projectId, buildCreateTaskPayload(values));
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create task");
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Create task</DialogTitle>
          <DialogDescription>
            Add a task quickly with just a title and project, or expand scheduling details.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <CreateTaskBasicFields
            form={form}
            projects={projects}
            phases={phases}
            currentUser={currentUser}
            onPatch={patchForm}
          />
          <CreateTaskSchedulingSection
            form={form}
            showScheduling={showScheduling}
            outsidePhaseWarning={outsidePhaseWarning}
            onToggle={() => {
              setShowScheduling((prev) => !prev);
            }}
            onPatch={patchForm}
          />
          {(error || Object.values(errors)[0]) && (
            <p className="text-xs text-red-600" role="alert">
              {error ?? Object.values(errors)[0]?.message}
            </p>
          )}
        </div>
        <CreateTaskFooter
          disabled={!form.title.trim() || !form.projectId || isSubmitting}
          submitting={isSubmitting}
          onClose={onClose}
          onSubmit={() => {
            void handleSubmit(submit)();
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function CreateTaskFooter({
  disabled,
  submitting,
  onClose,
  onSubmit,
}: {
  disabled: boolean;
  submitting: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  return (
    <DialogFooter>
      <Button variant="outline" onClick={onClose}>
        Cancel
      </Button>
      <Button disabled={disabled} onClick={onSubmit}>
        {submitting ? "Creating..." : "Create task"}
      </Button>
    </DialogFooter>
  );
}

function CreateTaskBasicFields({
  form,
  projects,
  phases,
  currentUser,
  onPatch,
}: {
  form: CreateTaskFormValues;
  projects: Project[];
  phases: Phase[];
  currentUser: CurrentUser | null;
  onPatch: (patch: Partial<CreateTaskFormValues>) => void;
}) {
  return (
    <>
      <p className="text-xs font-semibold uppercase tracking-wide text-[#77788a]">
        Basic Information
      </p>
      <label className="block text-sm font-medium">
        Title *
        <Input
          autoFocus
          value={form.title}
          onChange={(event) => {
            onPatch({ title: event.target.value });
          }}
          placeholder="e.g. Prepare launch checklist"
          className="mt-1.5"
        />
      </label>
      <label className="block text-sm font-medium">
        Description
        <Textarea
          value={form.description}
          onChange={(event) => {
            onPatch({ description: event.target.value });
          }}
          placeholder="Optional details..."
          className="mt-1.5 min-h-16"
        />
      </label>
      <CreateTaskProjectPhaseRow
        form={form}
        projects={projects}
        phases={phases}
        onPatch={onPatch}
      />
      <CreateTaskMetaRow form={form} currentUser={currentUser} onPatch={onPatch} />
    </>
  );
}

function CreateTaskProjectPhaseRow({
  form,
  projects,
  phases,
  onPatch,
}: {
  form: CreateTaskFormValues;
  projects: Project[];
  phases: Phase[];
  onPatch: (patch: Partial<CreateTaskFormValues>) => void;
}) {
  const selectedProjectName = projects.find((project) => project.id === form.projectId)?.name;
  const selectedPhaseName = phases.find((phase) => phase.id === form.phaseId)?.name;

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block text-sm font-medium">
        Project *
        <Select
          value={form.projectId}
          onValueChange={(value) => {
            onPatch({ projectId: value ?? "", phaseId: NO_PHASE_VALUE });
          }}
        >
          <SelectTrigger className="mt-1.5 w-full">
            <SelectValue>{selectedProjectName ?? "Select project"}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {projects.map((proj) => (
              <SelectItem key={proj.id} value={proj.id}>
                {proj.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      <label className="block text-sm font-medium">
        Phase (optional)
        <Select
          value={form.phaseId}
          onValueChange={(value) => {
            onPatch({ phaseId: value ?? NO_PHASE_VALUE });
          }}
        >
          <SelectTrigger className="mt-1.5 w-full">
            <SelectValue>{selectedPhaseName ?? "Unassigned"}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_PHASE_VALUE}>Unassigned</SelectItem>
            {phases.map((phase) => (
              <SelectItem key={phase.id} value={phase.id}>
                {phase.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
    </div>
  );
}

function CreateTaskMetaRow({
  form,
  currentUser,
  onPatch,
}: {
  form: CreateTaskFormValues;
  currentUser: CurrentUser | null;
  onPatch: (patch: Partial<CreateTaskFormValues>) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="block text-sm font-medium">
        Priority
        <Select
          value={form.priority}
          onValueChange={(value) => {
            if (value) onPatch({ priority: value });
          }}
        >
          <SelectTrigger className="mt-1.5 w-full">
            <SelectValue />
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
      <label className="block text-sm font-medium">
        Status
        <Select
          value={form.status}
          onValueChange={(value) => {
            if (value) onPatch({ status: value });
          }}
        >
          <SelectTrigger className="mt-1.5 w-full">
            <SelectValue />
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
      <ProjectAssigneeSelect
        projectId={form.projectId}
        currentUser={currentUser}
        value={form.assigneeId}
        onChange={(assigneeId) => {
          onPatch({ assigneeId });
        }}
      />
    </div>
  );
}

function CreateTaskSchedulingSection({
  form,
  showScheduling,
  outsidePhaseWarning,
  onToggle,
  onPatch,
}: {
  form: CreateTaskFormValues;
  showScheduling: boolean;
  outsidePhaseWarning: boolean;
  onToggle: () => void;
  onPatch: (patch: Partial<CreateTaskFormValues>) => void;
}) {
  return (
    <div className="border-t border-[#e5e7ef] pt-3">
      <button
        type="button"
        onClick={onToggle}
        className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#77788a] hover:text-[#25243a]"
      >
        {showScheduling ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        Scheduling (optional)
      </button>
      {showScheduling && (
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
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
              placeholder="e.g. 60"
              className="mt-1.5"
            />
          </label>
        </div>
      )}
      {outsidePhaseWarning && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-[#a7803d]">
          <AlertTriangle size={14} />
          Task dates fall outside the selected phase date range.
        </p>
      )}
    </div>
  );
}

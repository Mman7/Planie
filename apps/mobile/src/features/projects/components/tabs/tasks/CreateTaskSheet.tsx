import { Ionicons } from "@expo/vector-icons";
import { Priority, TaskStatus } from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { taskStatusColors, theme } from "@/constants/theme";
import { cn } from "@/lib/utils";
import { createTask, type ApiPhase } from "../../../services/planning";
import { listMembers, type ProjectMember } from "../../../services/task-extras";

type CreateTaskInput = Parameters<typeof createTask>[1];

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

interface DraftTask {
  title: string;
  description: string;
  phaseId: string | null;
  priority: Priority;
  status: TaskStatus;
  assigneeId: string | null;
  startDate: string;
  dueDate: string;
}

function isInvalidDate(value: string) {
  return value.length > 0 && !DATE_PATTERN.test(value);
}

function OptionChips<T extends string>({
  label,
  options,
  selected,
  onSelect,
}: {
  label: string;
  options: { value: T | null; name: string }[];
  selected: T | null;
  onSelect: (value: T | null) => void;
}) {
  return (
    <View className="gap-1">
      <Text className="text-[13px] font-semibold text-foreground">{label}</Text>
      <View className="flex-row flex-wrap gap-2">
        {options.map((option) => {
          const active = option.value === selected;
          return (
            <Pressable
              key={option.value ?? "none"}
              accessibilityRole="button"
              accessibilityLabel={`${label}: ${option.name}`}
              accessibilityState={{ selected: active }}
              onPress={() => {
                onSelect(option.value);
              }}
              className={cn(
                "rounded-full border border-border px-3 py-2",
                active && "border-primary bg-secondary",
              )}
            >
              <Text
                className={cn(
                  "text-[13px] font-medium text-foreground",
                  active && "font-bold text-primary",
                )}
              >
                {option.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function SchedulingFields({
  draft,
  onChange,
}: {
  draft: DraftTask;
  onChange: (key: "startDate" | "dueDate", value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View className="gap-1">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => {
          setOpen((value) => !value);
        }}
        className="flex-row items-center gap-1.5 py-1.5"
      >
        <Ionicons
          name={open ? "chevron-down" : "chevron-forward"}
          size={14}
          color={theme.colors.muted}
        />
        <Text className="text-xs font-bold uppercase text-muted-foreground">
          Scheduling (optional)
        </Text>
      </Pressable>
      {open ? (
        <>
          <TextField
            label="Start date"
            placeholder="YYYY-MM-DD"
            autoCapitalize="none"
            value={draft.startDate}
            onChangeText={(value) => {
              onChange("startDate", value);
            }}
            issue={isInvalidDate(draft.startDate) ? "Use YYYY-MM-DD" : undefined}
          />
          <TextField
            label="Due date"
            placeholder="YYYY-MM-DD"
            autoCapitalize="none"
            value={draft.dueDate}
            onChangeText={(value) => {
              onChange("dueDate", value);
            }}
            issue={isInvalidDate(draft.dueDate) ? "Use YYYY-MM-DD" : undefined}
          />
        </>
      ) : null}
    </View>
  );
}

const PRIORITY_OPTIONS = Object.values(Priority).map((value) => ({ value, name: value }));
const STATUS_OPTIONS = Object.values(TaskStatus).map((value) => ({
  value,
  name: taskStatusColors[value].label,
}));

function CreateTaskFields({
  draft,
  projectName,
  phases,
  members,
  setField,
}: {
  draft: DraftTask;
  projectName: string;
  phases: ApiPhase[];
  members: ProjectMember[];
  setField: <K extends keyof DraftTask>(key: K, value: DraftTask[K]) => void;
}) {
  const phaseOptions = [
    { value: null, name: "Unassigned" },
    ...phases.map((phase) => ({ value: phase.id, name: phase.name })),
  ];
  const assigneeOptions = [
    { value: null, name: "Unassigned" },
    ...members.map((member) => ({ value: member.id, name: member.name })),
  ];
  return (
    <>
      <TextField
        label="Title *"
        placeholder="e.g. Prepare launch checklist"
        value={draft.title}
        onChangeText={(value) => {
          setField("title", value);
        }}
      />
      <TextField
        label="Description"
        placeholder="Optional details…"
        multiline
        textAlignVertical="top"
        className="min-h-[80px]"
        value={draft.description}
        onChangeText={(value) => {
          setField("description", value);
        }}
      />
      <View className="gap-1">
        <Text className="text-[13px] font-semibold text-foreground">Project *</Text>
        <View className="min-h-[48px] justify-center rounded-[10px] border border-border bg-background px-4">
          <Text className="text-[15px] text-foreground">{projectName}</Text>
        </View>
      </View>
      <OptionChips
        label="Phase (optional)"
        options={phaseOptions}
        selected={draft.phaseId}
        onSelect={(value) => {
          setField("phaseId", value);
        }}
      />
      <OptionChips
        label="Priority"
        options={PRIORITY_OPTIONS}
        selected={draft.priority}
        onSelect={(value) => {
          if (value !== null) setField("priority", value);
        }}
      />
      <OptionChips
        label="Status"
        options={STATUS_OPTIONS}
        selected={draft.status}
        onSelect={(value) => {
          if (value !== null) setField("status", value);
        }}
      />
      <OptionChips
        label="Assignee"
        options={assigneeOptions}
        selected={draft.assigneeId}
        onSelect={(value) => {
          setField("assigneeId", value);
        }}
      />
      <SchedulingFields
        draft={draft}
        onChange={(key, value) => {
          setField(key, value);
        }}
      />
    </>
  );
}

export function CreateTaskSheet({
  projectId,
  projectName,
  phases,
  defaultPhaseId,
  defaultStatus = TaskStatus.Todo,
  onClose,
}: {
  projectId: string;
  projectName: string;
  phases: ApiPhase[];
  defaultPhaseId: string | null;
  defaultStatus?: TaskStatus;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const members = useQuery({
    queryKey: ["projects", "members", projectId],
    queryFn: ({ signal }) => listMembers(projectId, signal),
  });
  const [draft, setDraft] = useState<DraftTask>({
    title: "",
    description: "",
    phaseId: defaultPhaseId,
    priority: Priority.Medium,
    status: defaultStatus,
    assigneeId: null,
    startDate: "",
    dueDate: "",
  });
  const create = useMutation({
    mutationFn: (input: CreateTaskInput) => createTask(projectId, input),
    onSuccess: () => {
      onClose();
      void queryClient.invalidateQueries({ queryKey: ["projects", "plan", projectId] });
    },
    onError: (err) => {
      Alert.alert("Could not create task", err.message);
    },
  });

  const setField = <K extends keyof DraftTask>(key: K, value: DraftTask[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };
  const canSubmit =
    draft.title.trim().length > 0 &&
    !isInvalidDate(draft.startDate) &&
    !isInvalidDate(draft.dueDate) &&
    !create.isPending;

  const submit = () => {
    create.mutate({
      title: draft.title.trim(),
      description: draft.description.trim() || null,
      phaseId: draft.phaseId,
      priority: draft.priority,
      status: draft.status,
      assigneeId: draft.assigneeId,
      startDate: draft.startDate || null,
      dueDate: draft.dueDate || null,
    });
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        className="flex-1 bg-black/35"
        onPress={onClose}
        accessibilityLabel="Close create task"
      />
      <View className="max-h-[90%] gap-2 rounded-t-[14px] bg-card p-4" accessibilityViewIsModal>
        <View className="flex-row items-center justify-between">
          <Text className="text-lg font-bold text-foreground">Create task</Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close">
            <Ionicons name="close" size={22} color={theme.colors.muted} />
          </Pressable>
        </View>
        <Text className="text-[13px] text-muted-foreground">
          Add a task with just a title and project.
        </Text>

        <ScrollView contentContainerClassName="gap-4 py-2" keyboardShouldPersistTaps="handled">
          <CreateTaskFields
            draft={draft}
            projectName={projectName}
            phases={phases}
            members={members.data ?? []}
            setField={setField}
          />
        </ScrollView>

        <View className="flex-row gap-2">
          <View className="flex-1">
            <Button title="Cancel" secondary onPress={onClose} />
          </View>
          <View className="flex-1">
            <Button
              title={create.isPending ? "Creating…" : "Create task"}
              disabled={!canSubmit}
              onPress={submit}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

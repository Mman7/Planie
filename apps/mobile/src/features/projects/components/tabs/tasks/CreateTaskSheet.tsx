import { Ionicons } from "@expo/vector-icons";
import { isValidDateOnly, Priority, TaskStatus } from "@repo/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { taskStatusColors, theme } from "@/constants/theme";
import { cn } from "@/lib/utils";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { createTask, type ApiPhase } from "../../../services/planning";
import { listMembers, type ProjectMember } from "../../../services/task-extras";

type CreateTaskInput = Parameters<typeof createTask>[1];
const taskSchema = z.object({
  title: z.string().trim().min(1, "Enter a task title."),
  description: z.string(),
  phaseId: z.string().nullable(),
  priority: z.enum(Priority),
  status: z.enum(TaskStatus),
  assigneeId: z.string().nullable(),
  startDate: z
    .string()
    .refine((value) => !value || isValidDateOnly(value), "Use a valid YYYY-MM-DD date."),
  dueDate: z
    .string()
    .refine((value) => !value || isValidDateOnly(value), "Use a valid YYYY-MM-DD date."),
});
type DraftTask = z.infer<typeof taskSchema>;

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
  control,
}: {
  control: ReturnType<typeof useForm<DraftTask>>["control"];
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
          {(["startDate", "dueDate"] as const).map((name) => (
            <Controller
              key={name}
              control={control}
              name={name}
              render={({ field, fieldState }) => (
                <TextField
                  label={name === "startDate" ? "Start date" : "Due date"}
                  placeholder="YYYY-MM-DD"
                  autoCapitalize="none"
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  issue={fieldState.error?.message}
                />
              )}
            />
          ))}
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
  control,
  projectName,
  phases,
  members,
}: {
  control: ReturnType<typeof useForm<DraftTask>>["control"];
  projectName: string;
  phases: ApiPhase[];
  members: ProjectMember[];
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
      <Controller
        control={control}
        name="title"
        render={({ field, fieldState }) => (
          <TextField
            label="Title *"
            placeholder="e.g. Prepare launch checklist"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            issue={fieldState.error?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="description"
        render={({ field }) => (
          <TextField
            label="Description"
            placeholder="Optional details…"
            multiline
            textAlignVertical="top"
            className="min-h-[80px]"
            value={field.value}
            onChangeText={field.onChange}
          />
        )}
      />
      <View className="gap-1">
        <Text className="text-[13px] font-semibold text-foreground">Project *</Text>
        <View className="min-h-[48px] justify-center rounded-[10px] border border-border bg-background px-4">
          <Text className="text-[15px] text-foreground">{projectName}</Text>
        </View>
      </View>
      <Controller
        control={control}
        name="phaseId"
        render={({ field }) => (
          <OptionChips
            label="Phase (optional)"
            options={phaseOptions}
            selected={field.value}
            onSelect={field.onChange}
          />
        )}
      />
      <Controller
        control={control}
        name="priority"
        render={({ field }) => (
          <OptionChips
            label="Priority"
            options={PRIORITY_OPTIONS}
            selected={field.value}
            onSelect={(value) => {
              if (value !== null) field.onChange(value);
            }}
          />
        )}
      />
      <Controller
        control={control}
        name="status"
        render={({ field }) => (
          <OptionChips
            label="Status"
            options={STATUS_OPTIONS}
            selected={field.value}
            onSelect={(value) => {
              if (value !== null) field.onChange(value);
            }}
          />
        )}
      />
      <Controller
        control={control}
        name="assigneeId"
        render={({ field }) => (
          <OptionChips
            label="Assignee"
            options={assigneeOptions}
            selected={field.value}
            onSelect={field.onChange}
          />
        )}
      />
      <SchedulingFields control={control} />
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
  const { control, handleSubmit, formState, reset } = useForm<DraftTask>({
    resolver: zodResolver(taskSchema),
    defaultValues: {
      title: "",
      description: "",
      phaseId: defaultPhaseId,
      priority: Priority.Medium,
      status: defaultStatus,
      assigneeId: null,
      startDate: "",
      dueDate: "",
    },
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

  const submit = handleSubmit((draft) => {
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
  });

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) {
          reset();
          onClose();
        }
      }}
    >
      <SheetContent className="max-h-[90%] gap-2 p-4">
        <SheetHeader>
          <SheetTitle>Create task</SheetTitle>
          <SheetDescription>Add a task with just a title and project.</SheetDescription>
        </SheetHeader>

        <ScrollView contentContainerClassName="gap-4 py-2" keyboardShouldPersistTaps="handled">
          <CreateTaskFields
            control={control}
            projectName={projectName}
            phases={phases}
            members={members.data ?? []}
          />
        </ScrollView>

        <View className="flex-row gap-2">
          <View className="flex-1">
            <Button title="Cancel" secondary onPress={onClose} />
          </View>
          <View className="flex-1">
            <Button
              title={create.isPending ? "Creating…" : "Create task"}
              disabled={formState.isSubmitting || create.isPending}
              onPress={() => {
                void submit();
              }}
            />
          </View>
        </View>
      </SheetContent>
    </Sheet>
  );
}

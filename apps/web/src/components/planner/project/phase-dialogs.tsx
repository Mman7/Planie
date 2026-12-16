import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, type UseFormRegisterReturn } from "react-hook-form";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { CreatePhasePayload, Phase } from "@/lib/planner-types";
import { buildPhasePayload, phaseFormSchema, type PhaseFormValues } from "@/lib/planner-form";

function getInitialPhaseValues(initialPhase?: Phase) {
  return {
    name: initialPhase?.name ?? "",
    description: initialPhase?.description ?? "",
    startDate: initialPhase?.startDate ?? "",
    dueDate: initialPhase?.dueDate ?? "",
  };
}

export function PhaseFormDialog({
  title,
  submitLabel,
  initialPhase,
  onClose,
  onSubmit,
}: {
  title: string;
  submitLabel: string;
  initialPhase?: Phase;
  onClose: () => void;
  onSubmit: (input: CreatePhasePayload) => Promise<void>;
}) {
  const [error, setError] = useState<string | null>(null);
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PhaseFormValues>({
    resolver: zodResolver(phaseFormSchema),
    defaultValues: getInitialPhaseValues(initialPhase),
  });

  const save = async (values: PhaseFormValues) => {
    try {
      await onSubmit(buildPhasePayload(values));
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save phase");
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <PhaseFormFields
          control={control}
          registerName={register("name")}
          registerDescription={register("description")}
          error={error ?? Object.values(errors)[0]?.message}
        />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={isSubmitting}
            onClick={() => {
              void handleSubmit(save)().catch(() => undefined);
            }}
          >
            {isSubmitting ? "Saving..." : submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PhaseFormFields({
  control,
  registerName,
  registerDescription,
  error,
}: {
  control: ReturnType<typeof useForm<PhaseFormValues>>["control"];
  registerName: UseFormRegisterReturn;
  registerDescription: UseFormRegisterReturn;
  error?: string;
}) {
  return (
    <div className="space-y-3">
      <label className="block text-sm font-medium">
        Phase name *
        <Input autoFocus {...registerName} placeholder="e.g. Development" className="mt-1.5" />
      </label>
      <label className="block text-sm font-medium">
        Description
        <Textarea
          {...registerDescription}
          placeholder="Optional stage description..."
          className="mt-1.5 min-h-16"
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-medium text-[#5f6075]">
          Start date
          <Controller
            control={control}
            name="startDate"
            render={({ field }) => <DatePicker value={field.value} onChange={field.onChange} />}
          />
        </label>
        <label className="block text-xs font-medium text-[#5f6075]">
          Due date
          <Controller
            control={control}
            name="dueDate"
            render={({ field }) => <DatePicker value={field.value} onChange={field.onChange} />}
          />
        </label>
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

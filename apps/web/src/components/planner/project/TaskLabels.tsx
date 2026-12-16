import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SubmitEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { textField } from "@/lib/form-data";
import { createLabel, listLabels, setLabelApplied } from "@/lib/labels";
import { queryKeys } from "@/lib/query-keys";

export function TaskLabels({
  projectId,
  taskId,
  readOnly,
}: {
  projectId: string;
  taskId: string;
  readOnly?: boolean;
}) {
  const client = useQueryClient();
  const queryKey = queryKeys.taskLabels(projectId, taskId);
  const scope = { projectId, taskId };
  const query = useQuery({
    queryKey,
    queryFn: () => listLabels(scope),
  });

  const applyMutation = useMutation({
    mutationFn: ({ id, applied }: { id: string; applied: boolean }) =>
      setLabelApplied(scope, id, applied),
    onSuccess: (labels) => {
      client.setQueryData(queryKey, labels);
    },
  });

  const createMutation = useMutation({
    mutationFn: async ({ name, color }: { name: string; color: string }) => {
      const label = await createLabel(scope, { name, color });
      return setLabelApplied(scope, label.id, true);
    },
    onSuccess: (labels) => {
      client.setQueryData(queryKey, labels);
    },
  });

  const busy = applyMutation.isPending || createMutation.isPending;
  const mutationError = applyMutation.error ?? createMutation.error;
  const error = query.isError
    ? "Unable to load labels"
    : mutationError instanceof Error
      ? mutationError.message
      : mutationError
        ? "Unable to update labels"
        : undefined;

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    createMutation.mutate(
      { name: textField(form, "name"), color: textField(form, "color") },
      { onSuccess: () => element.reset() },
    );
  }

  const labels = query.data ?? [];
  return (
    <section className="space-y-2 border-t pt-3" aria-label="Task labels">
      <h3 className="text-sm font-semibold">Labels</h3>
      <div className="flex flex-wrap gap-1">
        {labels
          .filter((label) => !readOnly || label.applied)
          .map((label) => (
            <Button
              key={label.id}
              type="button"
              size="xs"
              variant={label.applied ? "secondary" : "outline"}
              aria-pressed={label.applied}
              disabled={busy || readOnly}
              onClick={() => {
                applyMutation.mutate({ id: label.id, applied: !label.applied });
              }}
            >
              <span className="size-2 rounded-full" style={{ backgroundColor: label.color }} />
              {label.name}
            </Button>
          ))}
      </div>
      {!readOnly && (
        <form className="flex flex-wrap items-center gap-2" onSubmit={submit}>
          <Input
            name="name"
            aria-label="New label name"
            placeholder="New label"
            required
            maxLength={60}
            className="w-40"
          />
          <Input
            name="color"
            aria-label="Label color"
            type="color"
            defaultValue="#7663c8"
            className="w-12 p-1"
          />
          <Button size="sm" variant="outline" disabled={busy}>
            Create and apply
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}

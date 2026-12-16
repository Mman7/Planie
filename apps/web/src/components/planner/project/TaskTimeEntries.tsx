import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type SubmitEvent } from "react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { textField } from "@/lib/form-data";
import { queryKeys } from "@/lib/query-keys";
import {
  createTimeEntry,
  deleteTimeEntry,
  getTimeLog,
  type TaskTimeLog,
  type TimeEntry,
} from "@/lib/time-entries";
import { ConfirmDialog } from "./phase-group";

interface TaskTimeEntriesProps {
  projectId: string;
  taskId: string;
  userId?: string;
  readOnly?: boolean;
}

function TimeEntryForm({
  busy,
  onSubmit,
}: {
  busy: boolean;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
}) {
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={onSubmit}>
      <Input
        name="date"
        type="date"
        aria-label="Time entry date"
        required
        className="w-40"
        defaultValue={format(new Date(), "yyyy-MM-dd")}
      />
      <Input
        name="minutes"
        type="number"
        min={1}
        max={1440}
        required
        aria-label="Minutes worked"
        placeholder="Minutes"
        className="w-24"
      />
      <Button size="sm" variant="outline" disabled={busy}>
        Log time
      </Button>
    </form>
  );
}

export function TaskTimeEntries({ projectId, taskId, userId, readOnly }: TaskTimeEntriesProps) {
  const [removing, setRemoving] = useState<TimeEntry>();
  const client = useQueryClient();
  const scope = { projectId, taskId };
  const queryKey = queryKeys.taskTimeEntries(projectId, taskId);
  const query = useQuery({
    queryKey,
    queryFn: () => getTimeLog(scope),
  });

  const createMutation = useMutation({
    mutationFn: ({ minutes, date }: { minutes: number; date: string }) =>
      createTimeEntry(scope, { minutes, date }),
    onSuccess: (entry) => {
      client.setQueryData<TaskTimeLog>(queryKey, (current) =>
        current
          ? {
              entries: [entry, ...current.entries].sort((a, b) => b.date.localeCompare(a.date)),
              totalMinutes: current.totalMinutes + entry.minutes,
            }
          : current,
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (entry: TimeEntry) => deleteTimeEntry(scope, entry.id).then(() => entry),
    onSuccess: (entry) => {
      client.setQueryData<TaskTimeLog>(queryKey, (current) =>
        current
          ? {
              entries: current.entries.filter(({ id }) => id !== entry.id),
              totalMinutes: current.totalMinutes - entry.minutes,
            }
          : current,
      );
    },
  });

  const busy = createMutation.isPending || deleteMutation.isPending;
  const mutationError = createMutation.error ?? deleteMutation.error;
  const error = query.isError
    ? "Unable to load time entries"
    : mutationError instanceof Error
      ? mutationError.message
      : mutationError
        ? "Unable to update the time log"
        : undefined;
  const log = query.data;

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const minutes = Number(textField(form, "minutes"));
    createMutation.mutate(
      { minutes, date: textField(form, "date") },
      { onSuccess: () => element.reset() },
    );
  }

  async function remove() {
    if (!removing) return;
    await deleteMutation.mutateAsync(removing);
  }

  return (
    <section aria-label="Task time log" className="space-y-2 border-t pt-3">
      <h3 className="text-sm font-semibold">Time log</h3>
      {error && (
        <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
          {error}
          {!log && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void query.refetch();
              }}
            >
              Retry
            </Button>
          )}
        </div>
      )}
      {log && (
        <>
          <p className="text-sm">Total time: {log.totalMinutes} minutes</p>
          <ul className="space-y-1">
            {log.entries.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between text-sm">
                <span>
                  {entry.date} · {entry.minutes} min
                </span>
                {!readOnly && entry.userId === userId && (
                  <Button
                    size="xs"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => {
                      setRemoving(entry);
                    }}
                  >
                    Delete entry
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {!readOnly && <TimeEntryForm busy={busy} onSubmit={submit} />}
        </>
      )}
      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => {
          if (!open) setRemoving(undefined);
        }}
        title="Delete time entry?"
        description="The minutes will be removed from this task’s total."
        onConfirm={remove}
      />
    </section>
  );
}

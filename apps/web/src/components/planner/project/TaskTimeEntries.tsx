import { useEffect, useState, type SubmitEvent } from "react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { textField } from "@/lib/form-data";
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
  const [log, setLog] = useState<TaskTimeLog>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<TimeEntry>();
  const [loadAttempt, setLoadAttempt] = useState(0);
  const scope = { projectId, taskId };

  useEffect(() => {
    let active = true;
    void getTimeLog({ projectId, taskId }).then(
      (data) => {
        if (active) setLog(data);
      },
      () => {
        if (active) setError("Unable to load time entries");
      },
    );
    return () => {
      active = false;
    };
  }, [loadAttempt, projectId, taskId]);

  async function run(action: (current: TaskTimeLog) => Promise<TaskTimeLog>) {
    if (!log || busy) return;
    setBusy(true);
    setError("");
    try {
      setLog(await action(log));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update the time log");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    void run(async (current) => {
      const minutes = Number(textField(form, "minutes"));
      const entry = await createTimeEntry(scope, { minutes, date: textField(form, "date") });
      element.reset();
      return {
        entries: [entry, ...current.entries].sort((a, b) => b.date.localeCompare(a.date)),
        totalMinutes: current.totalMinutes + minutes,
      };
    });
  }

  async function remove() {
    if (!removing) return;
    await run(async (current) => {
      await deleteTimeEntry(scope, removing.id);
      return {
        entries: current.entries.filter(({ id }) => id !== removing.id),
        totalMinutes: current.totalMinutes - removing.minutes,
      };
    });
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
                setError("");
                setLoadAttempt((attempt) => attempt + 1);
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

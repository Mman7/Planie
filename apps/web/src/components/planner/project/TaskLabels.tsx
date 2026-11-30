import { useEffect, useState, type SubmitEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { textField } from "@/lib/form-data";
import { createLabel, listLabels, setLabelApplied, type TaskLabel } from "@/lib/labels";

export function TaskLabels({
  projectId,
  taskId,
  readOnly,
}: {
  projectId: string;
  taskId: string;
  readOnly?: boolean;
}) {
  const [labels, setLabels] = useState<TaskLabel[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void listLabels({ projectId, taskId }).then(
      (items) => {
        if (active) setLabels(items);
      },
      () => {
        if (active) setError("Unable to load labels");
      },
    );
    return () => {
      active = false;
    };
  }, [projectId, taskId]);

  const scope = { projectId, taskId };
  async function run(action: () => Promise<TaskLabel[]>) {
    setBusy(true);
    setError("");
    try {
      setLabels(await action());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update labels");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    void run(async () => {
      const label = await createLabel(scope, {
        name: textField(form, "name"),
        color: textField(form, "color"),
      });
      const items = await setLabelApplied(scope, label.id, true);
      element.reset();
      return items;
    });
  }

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
                void run(() => setLabelApplied(scope, label.id, !label.applied));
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

import { useState, type SubmitEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { textField } from "@/lib/form-data";
import {
  createMilestone,
  deleteMilestone,
  updateMilestone,
  type Milestone,
} from "@/lib/milestones";
import { ConfirmDialog } from "./phase-group";
import { useMilestones } from "@/hooks/project/useMilestones";

interface FormProps {
  item: Milestone | null;
  busy: boolean;
  onSave: (form: FormData) => void;
  onCancel: () => void;
}

function MilestoneForm({ item, busy, onSave, onCancel }: FormProps) {
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSave(new FormData(event.currentTarget));
  };
  return (
    <form onSubmit={submit} className="grid gap-2 border-t pt-3">
      <label className="grid gap-1 text-sm">
        Title
        <Input name="title" required maxLength={200} defaultValue={item?.title} />
      </label>
      <label className="grid gap-1 text-sm">
        Due date
        <Input name="dueDate" type="date" required defaultValue={item?.dueDate} />
      </label>
      <label className="grid gap-1 text-sm">
        Description
        <Textarea name="description" maxLength={5000} defaultValue={item?.description ?? ""} />
      </label>
      <div className="flex gap-2">
        <Button size="sm" type="submit" disabled={busy}>
          Save milestone
        </Button>
        <Button size="sm" type="button" variant="outline" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function saveMilestone(projectId: string, form: FormData, item: Milestone | null | undefined) {
  const input = {
    title: textField(form, "title").trim(),
    description: textField(form, "description").trim() || null,
    dueDate: textField(form, "dueDate"),
  };
  return item ? updateMilestone(projectId, item.id, input) : createMilestone(projectId, input);
}

function MilestoneStatus({
  loading,
  message,
  empty,
}: {
  loading: boolean;
  message?: string;
  empty: boolean;
}) {
  if (loading) return <p className="text-sm">Loading milestones…</p>;
  if (message)
    return (
      <p role="alert" className="text-sm text-destructive">
        {message}
      </p>
    );
  return empty ? <p className="text-sm text-muted-foreground">No milestones yet.</p> : null;
}

function MilestoneRow({
  item,
  readOnly,
  busy,
  onToggle,
  onEdit,
  onDelete,
}: {
  item: Milestone;
  readOnly?: boolean;
  busy: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
      <div>
        <p className="text-sm font-medium">{item.title}</p>
        <p className="text-xs text-muted-foreground">
          {item.dueDate} · {item.status === "COMPLETED" ? "Completed" : "Pending"}
        </p>
        {item.description && <p className="mt-1 text-sm">{item.description}</p>}
      </div>
      {!readOnly && (
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="outline" disabled={busy} onClick={onToggle}>
            {item.status === "COMPLETED" ? "Reopen" : "Mark complete"}
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={onEdit}>
            Edit
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={onDelete}>
            Delete
          </Button>
        </div>
      )}
    </div>
  );
}

export function ProjectMilestones({
  projectId,
  readOnly,
}: {
  projectId: string;
  readOnly?: boolean;
}) {
  const { items, error, loading, refresh } = useMilestones(projectId);
  const [editing, setEditing] = useState<Milestone | null>();
  const [removing, setRemoving] = useState<Milestone | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setFailure(undefined);
    try {
      await action();
      refresh();
      setEditing(undefined);
      setRemoving(null);
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : "Unable to save milestone");
    } finally {
      setBusy(false);
    }
  };

  const save = (form: FormData) => {
    void run(() => saveMilestone(projectId, form, editing));
  };
  const message = failure ?? error;

  return (
    <section className="space-y-3 rounded-lg border border-[#e2e4ec] bg-white p-5 md:col-span-2">
      <div className="flex justify-between gap-2">
        <h2 className="text-sm font-semibold">Milestones</h2>
        {!readOnly && (
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => {
              setEditing(null);
            }}
          >
            Add milestone
          </Button>
        )}
      </div>
      <MilestoneStatus loading={loading} message={message} empty={items.length === 0} />
      {items.map((item) => (
        <MilestoneRow
          key={item.id}
          item={item}
          busy={busy}
          readOnly={readOnly}
          onToggle={() => {
            void run(() =>
              updateMilestone(projectId, item.id, {
                status: item.status === "COMPLETED" ? "PENDING" : "COMPLETED",
              }),
            );
          }}
          onEdit={() => {
            setEditing(item);
          }}
          onDelete={() => {
            setRemoving(item);
          }}
        />
      ))}
      {editing !== undefined && (
        <MilestoneForm
          key={editing?.id}
          item={editing}
          busy={busy}
          onSave={save}
          onCancel={() => {
            setEditing(undefined);
          }}
        />
      )}
      <ConfirmDialog
        open={Boolean(removing)}
        title="Delete milestone?"
        description="This permanently removes the milestone from the project."
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        onConfirm={async () => {
          if (removing) await run(() => deleteMilestone(projectId, removing.id));
        }}
      />
    </section>
  );
}

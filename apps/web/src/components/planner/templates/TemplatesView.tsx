import { useEffect, useState, type SubmitEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { textField } from "@/lib/form-data";
import type { Project } from "@/lib/planner-types";
import {
  createFromTemplate,
  deleteTemplate,
  listTemplates,
  saveTemplate,
  type ProjectTemplate,
} from "@/lib/templates";
import { ConfirmDialog } from "../project/phase-group";
import { PageHeader } from "../view-common";

interface TemplatesViewProps {
  projects: Project[];
  onBlank: () => void;
  onCreated: (id: string) => Promise<void>;
}

function SaveTemplateForm({
  projects,
  busy,
  onSave,
}: {
  projects: Project[];
  busy: boolean;
  onSave: (projectId: string, name: string) => void;
}) {
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onSave(textField(form, "project"), textField(form, "name"));
  }
  return (
    <form
      className="grid gap-3 rounded-lg border bg-white p-4 sm:grid-cols-3 sm:items-end"
      onSubmit={submit}
    >
      <label className="grid gap-1 text-sm">
        Source project
        <select name="project" required className="h-8 rounded-lg border bg-background px-2">
          {projects.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm">
        Template name
        <Input name="name" maxLength={200} required />
      </label>
      <Button disabled={busy || projects.length === 0}>Save private template</Button>
    </form>
  );
}

function TemplateCard({
  item,
  busy,
  onUse,
  onDelete,
}: {
  item: ProjectTemplate;
  busy: boolean;
  onUse: () => void;
  onDelete: () => void;
}) {
  return (
    <article className="space-y-2 rounded-lg border bg-white p-4">
      <h2 className="font-semibold">{item.name}</h2>
      <p className="text-xs text-muted-foreground">
        {item.builtIn ? "Starter" : "Private"} · {item.taskCount} tasks
      </p>
      {item.description && <p className="line-clamp-3 text-sm">{item.description}</p>}
      <div className="flex gap-2">
        <Button size="sm" disabled={busy} onClick={onUse}>
          Use template
        </Button>
        {!item.builtIn && (
          <Button size="sm" variant="ghost" disabled={busy} onClick={onDelete}>
            Delete
          </Button>
        )}
      </div>
    </article>
  );
}

export function TemplatesView({ projects, onBlank, onCreated }: TemplatesViewProps) {
  const [items, setItems] = useState<ProjectTemplate[]>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<ProjectTemplate>();

  useEffect(() => {
    let active = true;
    void listTemplates().then(
      (templates) => {
        if (active) setItems(templates);
      },
      () => {
        if (active) setError("Unable to load templates");
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update templates");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4">
      <PageHeader
        title="Templates"
        description="Start with a reusable project structure."
        action={
          <Button variant="outline" onClick={onBlank}>
            Create without a template
          </Button>
        }
      />
      <SaveTemplateForm
        projects={projects}
        busy={busy}
        onSave={(projectId, name) => {
          void run(async () => {
            await saveTemplate(projectId, name);
            setItems(await listTemplates());
          });
        }}
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {!items && !error && <p className="text-sm text-muted-foreground">Loading templates…</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {items?.map((item) => (
          <TemplateCard
            key={item.id}
            item={item}
            busy={busy}
            onUse={() => {
              void run(async () => {
                const project = await createFromTemplate(item.id);
                await onCreated(project.id);
              });
            }}
            onDelete={() => {
              setRemoving(item);
            }}
          />
        ))}
      </div>
      <ConfirmDialog
        open={Boolean(removing)}
        title="Delete template?"
        description="Projects created from this template will still be available."
        onOpenChange={(open) => {
          if (!open) setRemoving(undefined);
        }}
        onConfirm={async () => {
          if (!removing) return;
          await run(async () => {
            await deleteTemplate(removing.id);
            setItems((current) => current?.filter((item) => item.id !== removing.id));
          });
        }}
      />
    </div>
  );
}

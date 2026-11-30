import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { deleteComment, listComments, saveComment, type TaskComment } from "@/lib/comments";
import { ConfirmDialog } from "./phase-group";

interface TaskCommentsProps {
  projectId: string;
  taskId: string;
  userId?: string;
  readOnly?: boolean;
}

function CommentRow({
  comment,
  mine,
  onEdit,
  onDelete,
}: {
  comment: TaskComment;
  mine: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <li className="space-y-1 border-b pb-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <strong>{comment.author}</strong>
        <time dateTime={comment.createdAt} className="text-xs text-muted-foreground">
          {new Date(comment.createdAt).toLocaleDateString()}
        </time>
        {mine && (
          <>
            <Button type="button" size="xs" variant="ghost" onClick={onEdit}>
              Edit
            </Button>
            <Button type="button" size="xs" variant="ghost" onClick={onDelete}>
              Delete
            </Button>
          </>
        )}
      </div>
      <p className="text-sm break-words whitespace-pre-wrap">{comment.content}</p>
    </li>
  );
}

export function TaskComments({ projectId, taskId, userId, readOnly }: TaskCommentsProps) {
  const [comments, setComments] = useState<TaskComment[]>();
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<string>();
  const [removing, setRemoving] = useState<string>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    void listComments({ projectId, taskId }).then(
      (items) => {
        if (active) setComments(items);
      },
      () => {
        if (active) setError("Unable to load task comments.");
      },
    );
    return () => {
      active = false;
    };
  }, [projectId, taskId, revision]);

  const reset = () => {
    setDraft("");
    setEditing(undefined);
  };
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await action();
      setRevision((value) => value + 1);
      reset();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save comment");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-label="Task comments" className="space-y-2 border-t pt-3">
      <h3 className="text-sm font-semibold">Comments</h3>
      <ul className="space-y-2">
        {comments?.map((comment) => (
          <CommentRow
            key={comment.id}
            comment={comment}
            mine={!readOnly && comment.userId === userId && !busy}
            onEdit={() => {
              setEditing(comment.id);
              setDraft(comment.content);
            }}
            onDelete={() => {
              setRemoving(comment.id);
            }}
          />
        ))}
      </ul>
      {comments?.length === 0 && <p className="text-sm text-muted-foreground">No comments yet.</p>}
      {!readOnly && (
        <>
          <Textarea
            aria-label="Comment"
            value={draft}
            maxLength={5000}
            disabled={busy}
            onChange={(event) => {
              setDraft(event.target.value);
            }}
          />
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              disabled={busy || !draft.trim()}
              onClick={() => {
                void run(() => saveComment({ projectId, taskId }, draft.trim(), editing));
              }}
            >
              {editing ? "Save comment" : "Post comment"}
            </Button>
            {editing && (
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={reset}>
                Cancel
              </Button>
            )}
          </div>
        </>
      )}
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      <ConfirmDialog
        open={Boolean(removing)}
        title="Delete comment?"
        description="This permanently removes the comment."
        onOpenChange={(open) => {
          if (!open) setRemoving(undefined);
        }}
        onConfirm={async () => {
          if (removing) await run(() => deleteComment({ projectId, taskId }, removing));
        }}
      />
    </section>
  );
}

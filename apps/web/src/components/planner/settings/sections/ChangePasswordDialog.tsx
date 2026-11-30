import { useState, type SubmitEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { changePassword } from "@/lib/auth";
import { textField } from "@/lib/form-data";

export function ChangePasswordDialog() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const current = textField(form, "current");
    const next = textField(form, "next");
    if (next !== form.get("confirm")) {
      setError("The new passwords must match.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      await changePassword(current, next);
      setOpen(false);
      toast.success("Password changed");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to change your password");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        setError("");
        setOpen(next);
      }}
    >
      <DialogTrigger
        render={
          <Button variant="outline" size="sm">
            Change password
          </Button>
        }
      />
      <DialogContent>
        <DialogTitle>Change password</DialogTitle>
        <DialogDescription>This signs out your other sessions.</DialogDescription>
        <form className="grid gap-3" onSubmit={(event) => void submit(event)}>
          <label className="grid gap-1 text-sm">
            Current password
            <Input name="current" type="password" autoComplete="current-password" required />
          </label>
          <label className="grid gap-1 text-sm">
            New password
            <Input
              name="next"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              required
            />
          </label>
          <label className="grid gap-1 text-sm">
            Confirm new password
            <Input name="confirm" type="password" autoComplete="new-password" required />
          </label>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Change password"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

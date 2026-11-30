import { useState, type SubmitEvent } from "react";
import { useRouter } from "next/navigation";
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
import { textField } from "@/lib/form-data";
import { deleteAccount } from "@/lib/account";

export function DeleteAccountDialog() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState("");

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || confirmation !== "DELETE") return;
    setBusy(true);
    setError("");
    try {
      await deleteAccount(textField(new FormData(event.currentTarget), "password"), confirmation);
      router.replace("/login");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to delete account");
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        setOpen(next);
        setConfirmation("");
        setError("");
      }}
    >
      <DialogTrigger
        render={
          <Button variant="destructive" size="sm">
            Delete account
          </Button>
        }
      />
      <DialogContent>
        <DialogTitle>Delete your account?</DialogTitle>
        <DialogDescription>
          This permanently deletes your account and personal projects. Transfer ownership of any
          shared projects first.
        </DialogDescription>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            void submit(event);
          }}
        >
          <label className="grid gap-1 text-sm">
            Current password
            <Input name="password" type="password" required autoComplete="current-password" />
          </label>
          <label className="grid gap-1 text-sm">
            Type DELETE to confirm
            <Input
              value={confirmation}
              onChange={(event) => {
                setConfirmation(event.target.value);
              }}
              autoComplete="off"
              required
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              type="submit"
              variant="destructive"
              disabled={busy || confirmation !== "DELETE"}
            >
              {busy ? "Deleting…" : "Permanently delete account"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

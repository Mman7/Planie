import { useState } from "react";
import type { ProjectMemberRole } from "@repo/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createInvitation,
  removeMember,
  revokeInvitation,
  transferProject,
  updateMember,
  type ProjectMember,
} from "@/lib/collaboration";
import type { Project } from "@/lib/planner-types";
import { ConfirmDialog } from "./phase-group";
import { useProjectMembers } from "@/hooks/project/useProjectMembers";

function RolePicker({
  role,
  disabled,
  onChange,
  label,
}: {
  role: ProjectMemberRole;
  disabled: boolean;
  onChange: (value: ProjectMemberRole) => void;
  label: string;
}) {
  return (
    <select
      aria-label={label}
      value={role}
      disabled={disabled}
      className="h-8 rounded-lg border px-2 text-sm"
      onChange={(event) => {
        onChange(event.target.value === "EDITOR" ? "EDITOR" : "VIEWER");
      }}
    >
      <option value="EDITOR">Editor</option>
      <option value="VIEWER">Viewer</option>
    </select>
  );
}

interface MemberAction {
  member: ProjectMember;
  transfer: boolean;
}

function InviteControls({
  projectId,
  busy,
  run,
}: {
  projectId: string;
  busy: boolean;
  run: (action: () => Promise<unknown>) => Promise<void>;
}) {
  const [inviteRole, setInviteRole] = useState<ProjectMemberRole>("VIEWER");
  const [link, setLink] = useState<{ token: string; url: string }>();
  return (
    <div className="flex flex-wrap gap-2 border-t pt-3">
      <RolePicker
        role={inviteRole}
        disabled={busy}
        label="Invitation role"
        onChange={setInviteRole}
      />
      <Button
        size="sm"
        disabled={busy}
        onClick={() => {
          void run(async () => {
            const invite = await createInvitation(projectId, inviteRole);
            setLink({
              token: invite.token,
              url: new URL(`/invite/${invite.token}`, window.location.origin).href,
            });
          });
        }}
      >
        Generate invitation link
      </Button>
      {link && (
        <>
          <Input
            aria-label="Invitation link"
            readOnly
            value={link.url}
            onFocus={(event) => {
              event.target.select();
            }}
          />
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              void run(async () => {
                await revokeInvitation(projectId, link.token);
                setLink(undefined);
              });
            }}
          >
            Revoke link
          </Button>
        </>
      )}
    </div>
  );
}

function MemberRow({
  member,
  manage,
  archived,
  busy,
  onRoleChange,
  onConfirm,
}: {
  member: ProjectMember;
  manage: boolean;
  archived?: boolean;
  busy: boolean;
  onRoleChange: (role: ProjectMemberRole) => void;
  onConfirm: (transfer: boolean) => void;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <span>
        {member.name} · {member.role.toLowerCase()}
      </span>
      {manage && member.role !== "OWNER" && (
        <div className="flex flex-wrap gap-2">
          {!archived && (
            <>
              <RolePicker
                role={member.role}
                disabled={busy}
                label={`Role for ${member.name}`}
                onChange={(role) => {
                  onRoleChange(role);
                }}
              />
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  onConfirm(false);
                }}
              >
                Remove
              </Button>
            </>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => {
              onConfirm(true);
            }}
          >
            Transfer ownership
          </Button>
        </div>
      )}
    </li>
  );
}

export function ProjectMembers({
  project,
  onRefresh,
}: {
  project: Project;
  onRefresh?: () => Promise<void>;
}) {
  const { members, error, refresh } = useProjectMembers(project.id);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [confirm, setConfirm] = useState<MemberAction>();
  const owner = project.accessRole === "OWNER" && Boolean(onRefresh);
  const message = failure ?? error;
  const transferring = confirm?.transfer === true;

  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setFailure(undefined);
    try {
      await action();
      refresh();
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : "Unable to update project access");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-3 rounded-lg border bg-white p-4">
      <h2 className="text-sm font-semibold">Project members</h2>
      <ul className="space-y-2">
        {members.map((member) => (
          <MemberRow
            key={member.id}
            member={member}
            manage={owner}
            archived={project.archived}
            busy={busy}
            onRoleChange={(role) => {
              void run(() => updateMember(project.id, member.id, role));
            }}
            onConfirm={(transfer) => {
              setConfirm({ member, transfer });
            }}
          />
        ))}
      </ul>
      {owner && !project.archived && (
        <InviteControls projectId={project.id} busy={busy} run={run} />
      )}
      {message && (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      )}
      <ConfirmDialog
        open={Boolean(confirm)}
        confirmLabel={transferring ? "Transfer ownership" : "Remove member"}
        title={transferring ? "Transfer ownership?" : "Remove project member?"}
        description={
          transferring
            ? "You will remain on the project as an editor."
            : "This person will lose access to the project."
        }
        onOpenChange={(open) => {
          if (!open) setConfirm(undefined);
        }}
        onConfirm={async () => {
          if (!confirm) return;
          await run(async () => {
            if (confirm.transfer) await transferProject(project.id, confirm.member.id);
            else await removeMember(project.id, confirm.member.id);
            await onRefresh?.();
          });
        }}
      />
    </section>
  );
}

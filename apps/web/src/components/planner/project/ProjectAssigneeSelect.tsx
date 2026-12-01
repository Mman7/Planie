import type { CurrentUser } from "@/lib/auth";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useProjectMembers } from "@/hooks/project/useProjectMembers";

interface AssigneeSelectProps {
  projectId: string;
  currentUser: CurrentUser | null;
  value: string;
  onChange: (value: string) => void;
  compact?: boolean;
}

const UNASSIGNED = "__unassigned__";

export function ProjectAssigneeSelect({
  projectId,
  currentUser,
  value,
  onChange,
  compact,
}: AssigneeSelectProps) {
  const { members } = useProjectMembers(projectId);
  const eligible = members.filter((member) => member.role !== "VIEWER");
  const selected = eligible.find((member) => member.id === value);
  const self = currentUser?.id === value ? currentUser.name : undefined;
  return (
    <label
      className={
        compact
          ? "grid grid-cols-[5.75rem_minmax(0,1fr)] items-center text-xs text-[#6b637d]"
          : "block text-sm font-medium"
      }
    >
      Assignee
      <Select
        value={value}
        onValueChange={(next) => {
          onChange(next ?? UNASSIGNED);
        }}
      >
        <SelectTrigger
          aria-label="Assignee"
          className={cn(
            compact
              ? "h-8 w-fit max-w-full border-0 bg-transparent px-2 text-foreground shadow-none"
              : "mt-1.5 w-full",
          )}
        >
          <SelectValue>{selected?.name ?? self ?? "Unassigned"}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={UNASSIGNED}>Unassigned</SelectItem>
          {eligible.map((member) => (
            <SelectItem key={member.id} value={member.id}>
              {member.name}
            </SelectItem>
          ))}
          {eligible.length === 0 && currentUser && (
            <SelectItem value={currentUser.id}>{currentUser.name}</SelectItem>
          )}
        </SelectContent>
      </Select>
    </label>
  );
}

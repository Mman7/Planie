import { PhaseStatus } from "@repo/shared";
import { Check } from "lucide-react";
import { cn } from "../view-common";

export function TimelineIndicator({
  phaseNumber,
  status,
  isLast,
}: {
  phaseNumber?: number;
  status: PhaseStatus;
  isLast: boolean;
}) {
  if (phaseNumber === undefined) return null;

  const isDone = status === PhaseStatus.Completed;
  const isInProgress = status === PhaseStatus.InProgress;

  return (
    <div className="mr-3 flex w-7 shrink-0 flex-col items-center">
      <div
        className={cn(
          "mt-4 flex size-7 items-center justify-center rounded-full text-xs font-bold",
          isDone && "bg-[#118A54] text-white",
          isInProgress && "bg-primary text-primary-foreground",
          !isDone && !isInProgress && "border border-[#e3ddef] bg-white text-muted-foreground",
        )}
      >
        {isDone ? <Check className="size-4" /> : phaseNumber}
      </div>
      {!isLast && <div className="mt-1 w-[1.5px] flex-1 bg-[#e3ddef]" />}
    </div>
  );
}

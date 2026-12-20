import { Pressable, Text } from "react-native";
import { Button } from "@/components/ui/Button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { ApiPhase } from "../../../services/planning";

export function MoveTaskSheet({
  visible,
  taskTitle,
  phases,
  currentPhaseId,
  onSelect,
  onClose,
}: {
  visible: boolean;
  taskTitle: string;
  phases: ApiPhase[];
  currentPhaseId: string | null;
  onSelect: (phaseId: string | null) => void;
  onClose: () => void;
}) {
  const options: { id: string | null; name: string }[] = [
    ...phases.map((phase) => ({ id: phase.id, name: phase.name })),
    { id: null, name: "Unassigned" },
  ];

  return (
    <Sheet
      open={visible}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent className="gap-2 p-4">
        <SheetHeader>
          <SheetTitle numberOfLines={2}>Move "{taskTitle}"</SheetTitle>
        </SheetHeader>
        {options.map((option) => {
          const current = option.id === currentPhaseId;
          return (
            <Pressable
              key={option.id ?? "unassigned"}
              accessibilityRole="button"
              accessibilityLabel={`Move to ${option.name}`}
              accessibilityState={{ disabled: current, selected: current }}
              disabled={current}
              onPress={() => {
                onSelect(option.id);
              }}
              className={cn(
                "flex-row items-center justify-between rounded-[10px] border border-border p-3",
                current && "opacity-50",
              )}
            >
              <Text className="text-[15px] font-medium text-foreground">{option.name}</Text>
              {current ? <Text className="text-xs text-muted-foreground">Current</Text> : null}
            </Pressable>
          );
        })}
        <Button title="Cancel" secondary onPress={onClose} />
      </SheetContent>
    </Sheet>
  );
}

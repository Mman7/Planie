import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";
import { cn } from "@/lib/utils";

export type TimelineStatus = "completed" | "in_progress" | "not_started";

export function TimelineIndicator({
  phaseNumber,
  status,
  isLastPhase,
}: {
  phaseNumber?: number;
  status: TimelineStatus;
  isLastPhase?: boolean;
}) {
  if (phaseNumber === undefined) return null;
  const isDone = status === "completed";
  const isInProgress = status === "in_progress";

  return (
    <View className="mr-2.5 w-7 items-center">
      <View
        className={cn(
          "mt-4 h-7 w-7 items-center justify-center rounded-full",
          isDone && "bg-[#118A54]",
          isInProgress && "bg-primary",
          !isDone && !isInProgress && "border border-border bg-card",
        )}
      >
        {isDone ? (
          <Ionicons name="checkmark" size={16} color="#FFFFFF" />
        ) : (
          <Text
            className={cn(
              "text-[12px] font-bold",
              isInProgress ? "text-primary-foreground" : "text-muted-foreground",
            )}
          >
            {phaseNumber}
          </Text>
        )}
      </View>
      {!isLastPhase ? <View className="mt-1 w-[1.5px] flex-1 bg-border" /> : null}
    </View>
  );
}

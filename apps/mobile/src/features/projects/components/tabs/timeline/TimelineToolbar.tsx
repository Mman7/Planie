import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { colors } from "@/constants/theme";
import { cn } from "@/lib/utils";
import type { TimelineZoom } from "./timeline-date-utils";

const ZOOMS: { value: TimelineZoom; label: string }[] = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "quarter", label: "Quarter" },
];

export function TimelineToolbar({
  projectName,
  rangeLabel,
  zoom,
  showDependencies,
  compactSidebar,
  onZoomChange,
  onToday,
  onToggleDependencies,
  onToggleSidebar,
}: {
  projectName: string;
  rangeLabel: string;
  zoom: TimelineZoom;
  showDependencies: boolean;
  compactSidebar: boolean;
  onZoomChange: (zoom: TimelineZoom) => void;
  onToday: () => void;
  onToggleDependencies: () => void;
  onToggleSidebar: () => void;
}) {
  return (
    <View className="gap-2 rounded-[8px] border border-border bg-card p-3">
      <View className="flex-row items-center justify-between gap-3">
        <View className="min-w-0 flex-1">
          <Text className="text-[15px] font-bold text-foreground" numberOfLines={1}>
            {projectName}
          </Text>
          <Text className="text-xs text-muted-foreground" numberOfLines={1}>
            {rangeLabel}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Scroll to today"
          className="flex-row items-center gap-1 rounded-[6px] border border-border bg-background px-2.5 py-2"
          onPress={onToday}
        >
          <Ionicons name="locate-outline" size={15} color={colors.light.primary} />
          <Text className="text-xs font-semibold text-primary">Today</Text>
        </Pressable>
      </View>
      <View className="flex-row items-center gap-2">
        <View className="flex-1 flex-row rounded-[7px] bg-muted p-[2px]">
          {ZOOMS.map((option) => (
            <Pressable
              key={option.value}
              accessibilityRole="tab"
              accessibilityState={{ selected: zoom === option.value }}
              className={cn(
                "flex-1 items-center rounded-[5px] px-1 py-2",
                zoom === option.value && "bg-card",
              )}
              onPress={() => {
                onZoomChange(option.value);
              }}
            >
              <Text
                className={cn(
                  "text-[11px] font-medium text-muted-foreground",
                  zoom === option.value && "font-bold text-foreground",
                )}
              >
                {option.label}
              </Text>
            </Pressable>
          ))}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Toggle dependency lines"
          accessibilityState={{ selected: showDependencies }}
          className={cn(
            "h-9 w-9 items-center justify-center rounded-[6px] border border-border",
            showDependencies ? "bg-secondary" : "bg-background",
          )}
          onPress={onToggleDependencies}
        >
          <Ionicons
            name="git-network-outline"
            size={17}
            color={showDependencies ? colors.light.primary : colors.light.mutedForeground}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Toggle compact task sidebar"
          accessibilityState={{ selected: compactSidebar }}
          className={cn(
            "h-9 w-9 items-center justify-center rounded-[6px] border border-border",
            compactSidebar ? "bg-secondary" : "bg-background",
          )}
          onPress={onToggleSidebar}
        >
          <Ionicons
            name="list-outline"
            size={17}
            color={compactSidebar ? colors.light.primary : colors.light.mutedForeground}
          />
        </Pressable>
      </View>
    </View>
  );
}

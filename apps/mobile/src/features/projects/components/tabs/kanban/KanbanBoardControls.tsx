import { Ionicons } from "@expo/vector-icons";
import { Priority } from "@repo/shared";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { theme } from "@/constants/theme";
import { cn } from "@/lib/utils";
import type { ApiPhase } from "../../../services/planning";
import type { KanbanFilters, KanbanSort } from "./kanban-utils";

const SORT_OPTIONS: { value: KanbanSort; label: string }[] = [
  { value: "manual", label: "Manual" },
  { value: "dueDate", label: "Due date" },
  { value: "priority", label: "Priority" },
  { value: "title", label: "Title" },
];

export const EMPTY_KANBAN_FILTERS: KanbanFilters = {
  priority: null,
  phaseId: null,
  overdueOnly: false,
  unassignedOnly: false,
};

function FilterChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      className={cn(
        "rounded-full border border-border bg-background px-3 py-2",
        selected && "border-primary bg-secondary",
      )}
    >
      <Text className={cn("text-xs font-semibold text-foreground", selected && "text-primary")}>
        {label}
      </Text>
    </Pressable>
  );
}

function SortControls({ sort, onSort }: { sort: KanbanSort; onSort: (next: KanbanSort) => void }) {
  return (
    <View className="gap-2">
      <Text className="text-xs font-bold uppercase text-muted-foreground">Sort</Text>
      <View className="flex-row flex-wrap gap-2">
        {SORT_OPTIONS.map((option) => (
          <FilterChip
            key={option.value}
            label={option.label}
            selected={sort === option.value}
            onPress={() => {
              onSort(option.value);
            }}
          />
        ))}
      </View>
    </View>
  );
}

function PriorityControls({
  filters,
  onChange,
}: {
  filters: KanbanFilters;
  onChange: (next: KanbanFilters) => void;
}) {
  return (
    <View className="gap-2">
      <Text className="text-xs font-bold uppercase text-muted-foreground">Priority</Text>
      <View className="flex-row flex-wrap gap-2">
        <FilterChip
          label="Any"
          selected={filters.priority === null}
          onPress={() => {
            onChange({ ...filters, priority: null });
          }}
        />
        {Object.values(Priority).map((priority) => (
          <FilterChip
            key={priority}
            label={priority}
            selected={filters.priority === priority}
            onPress={() => {
              onChange({ ...filters, priority });
            }}
          />
        ))}
      </View>
    </View>
  );
}

function PhaseControls({
  phases,
  filters,
  onChange,
}: {
  phases: ApiPhase[];
  filters: KanbanFilters;
  onChange: (next: KanbanFilters) => void;
}) {
  if (phases.length === 0) return null;
  return (
    <View className="gap-2">
      <Text className="text-xs font-bold uppercase text-muted-foreground">Phase</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-2"
      >
        <FilterChip
          label="Any phase"
          selected={filters.phaseId === null}
          onPress={() => {
            onChange({ ...filters, phaseId: null });
          }}
        />
        {phases.map((phase) => (
          <FilterChip
            key={phase.id}
            label={phase.name}
            selected={filters.phaseId === phase.id}
            onPress={() => {
              onChange({ ...filters, phaseId: phase.id });
            }}
          />
        ))}
      </ScrollView>
    </View>
  );
}

export function KanbanBoardControls({
  phases,
  filters,
  sort,
  onChange,
  onSort,
  onClose,
}: {
  phases: ApiPhase[];
  filters: KanbanFilters;
  sort: KanbanSort;
  onChange: (next: KanbanFilters) => void;
  onSort: (next: KanbanSort) => void;
  onClose: () => void;
}) {
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1 bg-black/35" onPress={onClose} />
      <View className="gap-4 rounded-t-[14px] bg-card p-4 pb-7" accessibilityViewIsModal>
        <View className="flex-row items-center justify-between">
          <Text className="text-lg font-bold text-foreground">Board controls</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close board controls"
            onPress={onClose}
          >
            <Ionicons name="close" size={22} color={theme.colors.muted} />
          </Pressable>
        </View>
        <SortControls sort={sort} onSort={onSort} />
        <PriorityControls filters={filters} onChange={onChange} />
        <PhaseControls phases={phases} filters={filters} onChange={onChange} />
        <View className="flex-row flex-wrap gap-2">
          <FilterChip
            label="Overdue"
            selected={filters.overdueOnly}
            onPress={() => {
              onChange({ ...filters, overdueOnly: !filters.overdueOnly });
            }}
          />
          <FilterChip
            label="Unassigned"
            selected={filters.unassignedOnly}
            onPress={() => {
              onChange({ ...filters, unassignedOnly: !filters.unassignedOnly });
            }}
          />
        </View>
        <View className="flex-row gap-2">
          <View className="flex-1">
            <Button
              title="Clear"
              variant="outline"
              onPress={() => {
                onChange(EMPTY_KANBAN_FILTERS);
                onSort("manual");
              }}
            />
          </View>
          <View className="flex-1">
            <Button title="Done" onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

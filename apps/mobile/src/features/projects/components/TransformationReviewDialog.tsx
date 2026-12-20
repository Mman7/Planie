import { useState } from "react";
import { Modal, ScrollView, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Text } from "@/components/ui/text";
import type { ProjectTransformation } from "../services/projects";

type MovedItem = { id: string; title: string; from: string };
type MovedGroup = { title: string; items: MovedItem[] };
type AddedItem = { id: string; title: string };
type AddedGroup = { title: string; items: AddedItem[] };
type RemovedItem = { id: string; title: string };
type RemovedGroup = { title: string; items: RemovedItem[] };
type UpdatedItem = { id: string; title: string; fields: string[] };

const BORDER_BOTTOM_CLASS = "border-b border-border";
const CARD_HEADER_CLASS = `flex-row items-center justify-between ${BORDER_BOTTOM_CLASS} px-4 py-3`;

export function TransformationReviewDialog({
  proposal,
  visible,
  busy,
  error,
  onApply,
  onDiscard,
  applyTitle = "Apply changes",
  discardTitle = "Discard",
}: {
  proposal: ProjectTransformation;
  visible: boolean;
  busy: boolean;
  error?: string;
  onApply: (acknowledgeDeletions: boolean) => void;
  onDiscard: () => void;
  applyTitle?: string;
  discardTitle?: string;
}) {
  const movedGroups = buildMovedGroups(proposal);
  const updatedCount = proposal.changes.updated.length;
  const updatedItems = buildUpdatedItems(proposal);
  const addedGroups = buildAddedGroups(proposal);
  const removedGroups = buildRemovedGroups(proposal);
  const [destructiveAcknowledged, setDestructiveAcknowledged] = useState(false);
  const destructive = proposal.changes.removed.length > 0;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDiscard}>
      <View className="flex-1 justify-center bg-black/50 p-3">
        <View className="h-[92%] w-full self-center overflow-hidden rounded-[18px] bg-card shadow-lg">
          <View className={`${BORDER_BOTTOM_CLASS} px-5 pb-3 pt-5`}>
            <Text className="text-[20px] font-bold text-foreground">Review AI changes</Text>
          </View>

          <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, gap: 12 }}>
            <Card className="gap-1 rounded-[12px] bg-secondary p-3">
              <Text className="text-xs font-bold uppercase text-primary">What changed</Text>
              <Text className="text-[15px] leading-5 text-foreground">
                {proposal.summary || "Review the proposed project changes before applying them."}
              </Text>
            </Card>

            <TransformationOperationDetails proposal={proposal} />

            <View className="flex-row gap-2">
              <View className="min-h-[82px] flex-1 rounded-[12px] border border-border bg-card p-3">
                <Text className="text-[22px] font-bold text-primary">
                  {String(proposal.changes.added.length)}
                </Text>
                <Text className="mt-1 text-xs text-muted-foreground">Added</Text>
              </View>
              <View className="min-h-[82px] flex-1 rounded-[12px] border border-border bg-card p-3">
                <Text className="text-[22px] font-bold text-primary">{String(updatedCount)}</Text>
                <Text className="mt-1 text-xs text-muted-foreground">Updated</Text>
              </View>
              <View className="min-h-[82px] flex-1 rounded-[12px] border border-border bg-card p-3">
                <Text className="text-[22px] font-bold text-primary">
                  {String(proposal.changes.removed.length)}
                </Text>
                <Text className="mt-1 text-xs text-muted-foreground">Removed</Text>
              </View>
            </View>

            <ReviewChangeGroups
              proposal={proposal}
              addedGroups={addedGroups}
              movedGroups={movedGroups}
              updatedItems={updatedItems}
              removedGroups={removedGroups}
              destructive={destructive}
              destructiveAcknowledged={destructiveAcknowledged}
              onAcknowledge={() => {
                setDestructiveAcknowledged((current) => !current);
              }}
              error={error}
            />
          </ScrollView>

          <View className="flex-row gap-3 border-t border-border bg-card px-4 py-3">
            <Button
              className="flex-1"
              title={discardTitle}
              secondary
              disabled={busy}
              onPress={onDiscard}
            />
            <Button
              className="flex-1"
              title={busy ? "Applying…" : applyTitle}
              disabled={busy || (destructive && !destructiveAcknowledged)}
              onPress={() => {
                onApply(destructiveAcknowledged);
              }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function ReviewChangeGroups({
  proposal,
  addedGroups,
  movedGroups,
  updatedItems,
  removedGroups,
  destructive,
  destructiveAcknowledged,
  onAcknowledge,
  error,
}: {
  proposal: ProjectTransformation;
  addedGroups: AddedGroup[];
  movedGroups: MovedGroup[];
  updatedItems: UpdatedItem[];
  removedGroups: RemovedGroup[];
  destructive: boolean;
  destructiveAcknowledged: boolean;
  onAcknowledge: () => void;
  error?: string;
}) {
  return (
    <>
      {addedGroups.map((group, index) => (
        <AddedPhaseCard key={`added-phase-${String(index)}-${group.title}`} group={group} />
      ))}
      {movedGroups.map((group, index) => (
        <MovedPhaseCard key={`moved-phase-${String(index)}-${group.title}`} group={group} />
      ))}
      {updatedItems.length > 0 ? <UpdatedCard items={updatedItems} /> : null}
      {destructive ? (
        <Card className="gap-2 rounded-[12px] border border-destructive/30 bg-destructive/5 p-3">
          <Text className="font-bold text-destructive">
            {proposal.taskReplacements.length
              ? `${String(proposal.taskReplacements.length)} original task(s) will be replaced after confirmation`
              : `Destructive change: ${String(proposal.changes.removed.length)} ${proposal.changes.removed.length === 1 ? "entity" : "entities"} will be removed`}
          </Text>
          <Button
            title={destructiveAcknowledged ? "Deletion acknowledged" : "Acknowledge deletions"}
            secondary={!destructiveAcknowledged}
            onPress={onAcknowledge}
          />
        </Card>
      ) : null}
      {removedGroups.map((group, index) => (
        <RemovedPhaseCard key={`removed-phase-${String(index)}-${group.title}`} group={group} />
      ))}
      {error ? <Text className="px-1 text-sm text-destructive">{error}</Text> : null}
    </>
  );
}

function TransformationOperationDetails({ proposal }: { proposal: ProjectTransformation }) {
  const dependencyTitle = (id: string) =>
    proposal.originalProject.tasks.find((task) => task.id === id)?.title ?? id;
  return (
    <>
      {proposal.taskReplacements.map((replacement) => (
        <Card
          key={`split-replace-${replacement.originalTaskId}`}
          className="gap-2 rounded-[12px] border border-amber-300 bg-amber-50 p-3"
        >
          <Text className="text-xs font-bold uppercase text-amber-800">SPLIT_REPLACE</Text>
          <Text className="font-bold text-foreground">
            {replacement.originalTaskTitle} ({replacement.originalTaskId})
          </Text>
          <Text className="text-xs text-muted-foreground">Replaced by</Text>
          {replacement.replacementTasks.map((task, index) => (
            <Text key={task.ref} className="text-sm text-foreground">
              {String(index + 1)}. {task.title} [{task.ref}]
            </Text>
          ))}
          <View className={`${BORDER_BOTTOM_CLASS} my-1`} />
          <Text className="text-xs text-muted-foreground">
            Incoming prerequisites to first replacement:{" "}
            {replacement.dependencyMapping.incoming.map(dependencyTitle).join(", ") || "none"}
          </Text>
          <Text className="text-xs text-muted-foreground">
            Tasks depending on this original now depend on the final replacement:{" "}
            {replacement.dependencyMapping.outgoing.map(dependencyTitle).join(", ") || "none"}
          </Text>
          <Text className="text-xs font-bold text-destructive">
            The original is removed only after confirmation.
          </Text>
        </Card>
      ))}
      {proposal.orderingChanges.length > 0 ? <OrderingChanges proposal={proposal} /> : null}
      {proposal.dependencyChanges.length > 0 ? <DependencyChanges proposal={proposal} /> : null}
    </>
  );
}

function OrderingChanges({ proposal }: { proposal: ProjectTransformation }) {
  return (
    <Card className="gap-2 rounded-[12px] p-3">
      <Text className="text-xs font-bold uppercase text-primary">Ordering changes</Text>
      {proposal.orderingChanges.map((change) => (
        <Text key={`${change.entityType}-${change.entityId}`} className="text-sm">
          {change.entityTitle}: position {String(change.fromPosition)} to{" "}
          {String(change.toPosition)}
          {change.phaseName ? ` in ${change.phaseName}` : ""}
        </Text>
      ))}
    </Card>
  );
}

function DependencyChanges({ proposal }: { proposal: ProjectTransformation }) {
  return (
    <Card className="gap-2 rounded-[12px] p-3">
      <Text className="text-xs font-bold uppercase text-primary">Dependency changes</Text>
      {proposal.dependencyChanges.map((change, index) => (
        <Text key={`${change.action}-${String(index)}`} className="text-sm">
          {change.action === "ADDED" ? "Added" : "Removed"}: {change.taskTitle} depends on{" "}
          {change.dependsOnTitle}
        </Text>
      ))}
    </Card>
  );
}

function buildMovedGroups(proposal: ProjectTransformation): MovedGroup[] {
  const groups = new Map<string, MovedGroup>();
  addFieldMovedItems(groups, proposal);
  addUpdatedMovedItems(groups, proposal);
  return [...groups.values()].filter((group) => group.items.length > 0);
}

function addFieldMovedItems(groups: Map<string, MovedGroup>, proposal: ProjectTransformation) {
  for (const change of proposal.fieldChanges) {
    if (change.field !== "phaseId") continue;
    const destination = formatPhase(change.after, proposal, false);
    const id = change.entityId ?? `${change.type}-${change.entityName}-${destination}`;
    addMovedItem(groups, destination, {
      id,
      title: change.entityName,
      from: formatPhase(change.before, proposal, true),
    });
  }
}

function addUpdatedMovedItems(groups: Map<string, MovedGroup>, proposal: ProjectTransformation) {
  for (const update of proposal.changes.updated) {
    if (!update.fields.includes("phaseId") || update.type !== "task") continue;
    const task = proposal.proposedProject.project.tasks.find(
      (candidate) => candidate.id === update.id,
    );
    const destination = formatPhase(task?.phaseId ?? task?.phaseRef, proposal, false);
    const original = proposal.originalProject.tasks.find((candidate) => candidate.id === update.id);
    const phaseChange = proposal.fieldChanges.find(
      (change) => change.field === "phaseId" && change.entityId === update.id,
    );
    const from = phaseChange ? formatPhase(phaseChange.before, proposal, true) : "Current phase";
    addMovedItem(groups, destination, {
      id: update.id,
      title: original?.title ?? update.title,
      from,
    });
  }
}

function addMovedItem(groups: Map<string, MovedGroup>, destination: string, item: MovedItem) {
  const group = groups.get(destination) ?? { title: destination, items: [] };
  if (!group.items.some((candidate) => candidate.id === item.id)) {
    group.items.push(item);
  }
  groups.set(destination, group);
}

function buildUpdatedItems(proposal: ProjectTransformation): UpdatedItem[] {
  return proposal.changes.updated
    .filter(
      (change) => !(change.type === "task" && change.fields.every((field) => field === "phaseId")),
    )
    .map((change) => ({
      id: `${change.type}-${change.id}`,
      title: change.title,
      fields: change.fields.filter((field) => field !== "phaseId"),
    }))
    .filter((change) => change.fields.length > 0);
}

function buildAddedGroups(proposal: ProjectTransformation): AddedGroup[] {
  const groups = new Map<string, AddedGroup>();
  for (const [index, change] of proposal.changes.added.entries()) {
    const title = change.title ?? change.name ?? "Untitled";
    const destination = findAddedDestination(proposal, change, title);
    const group = groups.get(destination) ?? { title: destination, items: [] };
    group.items.push({ id: `added-${String(index)}-${title}`, title });
    groups.set(destination, group);
  }
  return [...groups.values()].filter((group) => group.items.length > 0);
}

function findAddedDestination(
  proposal: ProjectTransformation,
  change: ProjectTransformation["changes"]["added"][number],
  title: string,
): string {
  if (change.type === "phase") return title;
  const task = proposal.proposedProject.project.tasks.find((item) => item.title === title);
  return formatPhase(task?.phaseId ?? task?.phaseRef, proposal, false);
}

function buildRemovedGroups(proposal: ProjectTransformation): RemovedGroup[] {
  const groups = new Map<string, RemovedGroup>();
  for (const id of proposal.changes.removed) {
    const task = proposal.originalProject.tasks.find((item) => item.id === id);
    const phase = proposal.originalProject.phases.find((item) => item.id === id);
    const title = task?.title ?? phase?.name ?? "Removed item";
    const source = task ? findRemovedTaskSource(proposal, id, title) : (phase?.name ?? "Removed");
    const group = groups.get(source) ?? { title: source, items: [] };
    group.items.push({ id, title });
    groups.set(source, group);
  }
  return [...groups.values()].filter((group) => group.items.length > 0);
}

function findRemovedTaskSource(proposal: ProjectTransformation, id: string, title: string): string {
  const deletion = proposal.fieldChanges.find(
    (change) =>
      change.field === "entity" && (change.entityId === id || change.entityName === title),
  );
  const before = deletion?.before;
  if (typeof before !== "object" || before === null) return "Removed";
  const phaseId = (before as Record<string, unknown>).phaseId;
  return formatPhase(phaseId, proposal, true);
}

function AddedPhaseCard({ group }: { group: AddedGroup }) {
  const taskLabel = group.items.length === 1 ? "task" : "tasks";
  return (
    <Card className="gap-0 rounded-[12px] p-0">
      <View className={CARD_HEADER_CLASS}>
        <View className="flex-1 pr-3">
          <Text className="mb-1 text-[13px] font-bold text-emerald-600">Added to</Text>
          <Text className="text-[16px] font-bold text-emerald-600">{group.title}</Text>
        </View>
        <Text className="text-xs font-bold text-emerald-600">
          {String(group.items.length)} new {taskLabel}
        </Text>
      </View>
      {group.items.map((item, index) => (
        <CatalogItemRow
          key={item.id}
          title={item.title}
          badge="New"
          badgeTone="text-emerald-600"
          dotTone="bg-emerald-600"
          separated={index < group.items.length - 1}
        />
      ))}
    </Card>
  );
}

function RemovedPhaseCard({ group }: { group: RemovedGroup }) {
  const taskLabel = group.items.length === 1 ? "task" : "tasks";
  return (
    <Card className="gap-0 rounded-[12px] p-0">
      <View className={CARD_HEADER_CLASS}>
        <View className="flex-1 pr-3">
          <Text className="mb-1 text-[13px] font-bold text-destructive">Removed from</Text>
          <Text className="text-[16px] font-bold text-destructive">{group.title}</Text>
        </View>
        <Text className="text-xs font-bold text-destructive">
          {String(group.items.length)} {taskLabel}
        </Text>
      </View>
      {group.items.map((item, index) => (
        <CatalogItemRow
          key={item.id}
          title={item.title}
          badge="Removed"
          badgeTone="text-destructive"
          dotTone="bg-destructive"
          strikeThrough
          separated={index < group.items.length - 1}
        />
      ))}
    </Card>
  );
}

function CatalogItemRow({
  title,
  badge,
  badgeTone,
  dotTone,
  strikeThrough = false,
  separated,
}: {
  title: string;
  badge: string;
  badgeTone: string;
  dotTone: string;
  strikeThrough?: boolean;
  separated: boolean;
}) {
  const borderClass = separated ? BORDER_BOTTOM_CLASS : "";
  return (
    <View className={`flex-row items-center px-4 py-3 ${borderClass}`}>
      <View className={`mr-3 h-2 w-2 rounded-full ${dotTone}`} />
      <Text
        className={`flex-1 text-[15px] font-semibold text-foreground ${strikeThrough ? "line-through" : ""}`}
      >
        {title}
      </Text>
      <Text className={`ml-2 text-xs font-bold ${badgeTone}`}>{badge}</Text>
    </View>
  );
}

function UpdatedCard({ items }: { items: UpdatedItem[] }) {
  return (
    <Card className="gap-0 rounded-[12px] p-0">
      <View className={CARD_HEADER_CLASS}>
        <View className="flex-1 pr-3">
          <Text className="mb-1 text-[13px] font-bold text-primary">Updated</Text>
          <Text className="text-[16px] font-bold text-primary">Project items</Text>
        </View>
        <Text className="text-xs font-bold text-primary">
          {String(items.length)} {items.length === 1 ? "item" : "items"}
        </Text>
      </View>
      {items.map((item, index) => (
        <View
          key={item.id}
          className={`flex-row items-start px-4 py-3 ${index < items.length - 1 ? BORDER_BOTTOM_CLASS : ""}`}
        >
          <View className="mr-3 mt-1.5 h-2 w-2 rounded-full bg-primary" />
          <View className="flex-1">
            <Text className="text-[15px] font-semibold text-foreground">{item.title}</Text>
            <Text className="mt-0.5 text-[13px] text-muted-foreground">
              {formatUpdatedFields(item.fields)}
            </Text>
          </View>
        </View>
      ))}
    </Card>
  );
}

function formatUpdatedFields(fields: string[]): string {
  const labels: Record<string, string> = {
    title: "Name",
    name: "Name",
    description: "Description",
    priority: "Priority",
    status: "Status",
    estimatedMinutes: "Estimate",
    startDate: "Start date",
    dueDate: "Due date",
    dependencies: "Dependencies",
  };
  const uniqueLabels = [...new Set(fields.map((field) => labels[field] ?? field))];
  return uniqueLabels.join(", ");
}

function MovedPhaseCard({ group }: { group: MovedGroup }) {
  const taskLabel = group.items.length === 1 ? "task" : "tasks";
  return (
    <Card className="gap-0 rounded-[12px] p-0">
      <View className={CARD_HEADER_CLASS}>
        <View className="flex-1 pr-3">
          <Text className="mb-1 text-[13px] font-bold text-primary">MOVED INTO</Text>
          <Text className="text-[16px] font-bold text-primary">{group.title}</Text>
        </View>
        <Text className="text-xs font-bold text-primary">
          {String(group.items.length)} {taskLabel}
        </Text>
      </View>
      {group.items.map((item, index) => (
        <View
          key={item.id}
          className={`flex-row items-start px-4 py-3 ${index < group.items.length - 1 ? BORDER_BOTTOM_CLASS : ""}`}
        >
          <View className="mr-3 mt-1.5 h-2 w-2 rounded-full bg-primary" />
          <View className="flex-1">
            <Text className="text-[15px] font-semibold text-foreground">{item.title}</Text>
            <Text className="mt-0.5 text-[13px] text-muted-foreground">from {item.from}</Text>
          </View>
        </View>
      ))}
    </Card>
  );
}

function formatPhase(value: unknown, proposal: ProjectTransformation, original: boolean): string {
  if (typeof value !== "string") return "Unassigned";
  const phases = original
    ? proposal.originalProject.phases
    : proposal.proposedProject.project.phases;
  return (
    phases.find((phase) => phase.id === value || ("ref" in phase && phase.ref === value))?.name ??
    "Unknown phase"
  );
}

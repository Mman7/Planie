import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { ScreenContainer } from "@/components/layout/ScreenContainer";
import { Badge, BadgeTone, SegmentedControl } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ScreenState } from "@/components/ui/ScreenState";
import { cn } from "@/lib/utils";
import { listInbox, markInboxItemRead, refreshInbox, type InboxItem } from "../services/inbox";

type Filter = "all" | "unread";

function InboxItemCard({
  item,
  onOpen,
  onMarkRead,
}: {
  item: InboxItem;
  onOpen: (item: InboxItem) => void;
  onMarkRead: (id: string) => void;
}) {
  const unread = !item.readAt;

  return (
    <Pressable
      onPress={() => {
        onOpen(item);
      }}
    >
      <Card className={unread ? "border-primary" : undefined}>
        <View className="flex-row items-center justify-between">
          <Badge
            label={item.kind.replace(/_/g, " ")}
            tone={unread ? BadgeTone.Primary : BadgeTone.Neutral}
          />
          <Text className="text-xs text-muted-foreground">
            {new Date(item.createdAt).toLocaleDateString()}
          </Text>
        </View>
        <Text className={cn("text-[15px] text-foreground", unread && "font-semibold")}>
          {item.text}
        </Text>
        {unread ? (
          <Pressable
            onPress={() => {
              onMarkRead(item.id);
            }}
            className="self-start py-1"
          >
            <Text className="text-[13px] font-semibold text-primary">Mark as read</Text>
          </Pressable>
        ) : null}
      </Card>
    </Pressable>
  );
}

export function InboxScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter>("all");

  const inbox = useQuery({
    queryKey: ["inbox", "list"],
    queryFn: ({ signal }) => listInbox(signal),
    meta: { private: true },
  });

  const markRead = useMutation({
    mutationFn: (id: string) => markInboxItemRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["inbox", "list"] });
    },
  });

  const sync = useMutation({
    mutationFn: () =>
      refreshInbox({
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        dueDateRemindersEnabled: true,
        reminderDaysBefore: [0, 1],
        weeklySummaryEnabled: true,
        weeklySummaryDay: 0,
        weeklySummaryTime: "09:00",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["inbox", "list"] });
    },
  });

  const items = inbox.data ?? [];
  const unreadCount = items.filter((item) => !item.readAt).length;
  const visibleItems = filter === "unread" ? items.filter((item) => !item.readAt) : items;

  function openItem(item: InboxItem) {
    if (!item.readAt) {
      markRead.mutate(item.id);
    }
    if (item.projectId) {
      router.push({
        pathname: "/projects/[projectId]/tasks",
        params: { projectId: item.projectId },
      });
    }
  }

  return (
    <ScreenContainer title="Inbox">
      <View className="flex-row items-center gap-2">
        <View className="flex-1">
          <SegmentedControl
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: `All (${String(items.length)})` },
              { value: "unread", label: `Unread (${String(unreadCount)})` },
            ]}
          />
        </View>
        <Button
          title={sync.isPending ? "Syncing…" : "Sync"}
          secondary
          disabled={sync.isPending}
          onPress={() => {
            sync.mutate();
          }}
        />
      </View>

      {inbox.isPending ? <ScreenState message="Loading notifications…" loading /> : null}
      {inbox.isError ? (
        <ScreenState
          message={inbox.error.message}
          error
          onRetry={() => {
            void inbox.refetch();
          }}
        />
      ) : null}
      {inbox.isSuccess && visibleItems.length === 0 ? (
        <ScreenState
          message={filter === "unread" ? "You're all caught up." : "No notifications yet."}
        />
      ) : null}

      <View className="gap-2">
        {visibleItems.map((item) => (
          <InboxItemCard
            key={item.id}
            item={item}
            onOpen={openItem}
            onMarkRead={(id) => {
              markRead.mutate(id);
            }}
          />
        ))}
      </View>
    </ScreenContainer>
  );
}

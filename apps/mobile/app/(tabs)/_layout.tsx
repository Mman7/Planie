import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router/js-tabs";
import type { ComponentProps } from "react";
import type { ColorValue } from "react-native";
import { theme } from "@/constants/theme";

function tabIcon(name: ComponentProps<typeof Ionicons>["name"]) {
  return function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={color} size={size} />;
  };
}

const icons = {
  dashboard: tabIcon("grid-outline"),
  projects: tabIcon("folder-outline"),
  inbox: tabIcon("file-tray-outline"),
  assistant: tabIcon("sparkles-outline"),
  settings: tabIcon("sunny-outline"),
};

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.muted,
        tabBarStyle: {
          backgroundColor: theme.colors.surface,
          borderTopColor: theme.colors.border,
          height: 60,
          paddingBottom: 6,
          paddingTop: 4,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "500" },
      }}
    >
      <Tabs.Screen name="dashboard" options={{ title: "Workspace", tabBarIcon: icons.dashboard }} />
      <Tabs.Screen
        name="projects/index"
        options={{ title: "Projects", tabBarIcon: icons.projects }}
      />
      <Tabs.Screen name="inbox" options={{ title: "Inbox", tabBarIcon: icons.inbox }} />
      <Tabs.Screen name="assistant" options={{ title: "Assistant", tabBarIcon: icons.assistant }} />
      <Tabs.Screen name="settings" options={{ title: "Settings", tabBarIcon: icons.settings }} />
    </Tabs>
  );
}

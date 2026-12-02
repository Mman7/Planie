import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { theme } from "@/constants/theme";
import { useSession } from "@/features/auth/hooks/useSession";

function getInitials(name?: string | null) {
  if (!name?.trim()) return "PL";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
}

export function AppHeader() {
  const router = useRouter();
  const session = useSession();
  const initials = getInitials(session.data?.user.name);

  return (
    <SafeAreaView edges={["top"]} className="bg-card">
      <View className="h-[52px] flex-row items-center justify-between border-b border-border bg-card px-4">
        <View className="flex-row items-center gap-2.5">
          <View className="h-[30px] w-[30px] items-center justify-center rounded-lg bg-secondary">
            <Ionicons name="sparkles-outline" size={16} color={theme.colors.primary} />
          </View>
          <Text className="text-[17px] font-bold text-foreground">Planie</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open settings"
          className="h-8 w-8 items-center justify-center rounded-full bg-[#F1EFF7]"
          onPress={() => {
            router.push("/(tabs)/settings");
          }}
        >
          <Text className="text-xs font-semibold text-foreground">{initials}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

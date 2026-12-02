import type { PropsWithChildren } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppHeader } from "./AppHeader";

export function ScreenContainer({
  title,
  subtitle,
  showAppHeader = true,
  scrollEnabled = true,
  children,
}: PropsWithChildren<{
  title?: string;
  subtitle?: string;
  showAppHeader?: boolean;
  scrollEnabled?: boolean;
}>) {
  return (
    <SafeAreaView edges={["left", "right", "bottom"]} className="flex-1 bg-background">
      {showAppHeader ? <AppHeader /> : null}
      {scrollEnabled ? (
        <ScrollView
          contentContainerClassName="gap-3.5 p-4 pb-8"
          keyboardShouldPersistTaps="handled"
        >
          {title ? (
            <View className="gap-1">
              <Text accessibilityRole="header" className="text-[26px] font-bold text-foreground">
                {title}
              </Text>
              {subtitle ? <Text className="text-sm text-muted-foreground">{subtitle}</Text> : null}
            </View>
          ) : null}
          {children}
        </ScrollView>
      ) : (
        <View className="flex-1 gap-3.5 p-4 pb-8">
          {title ? (
            <View className="gap-1">
              <Text accessibilityRole="header" className="text-[26px] font-bold text-foreground">
                {title}
              </Text>
              {subtitle ? <Text className="text-sm text-muted-foreground">{subtitle}</Text> : null}
            </View>
          ) : null}
          {children}
        </View>
      )}
    </SafeAreaView>
  );
}

import "react-native-url-polyfill/auto";
import "../global.css";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { PortalHost } from "@rn-primitives/portal";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { ScreenState } from "@/components/ui/ScreenState";
import { useSession } from "@/features/auth/hooks/useSession";
import { resolveSessionNavigation } from "@/features/auth/services/navigation";
import { useDisplayPreferences } from "@/features/settings/hooks/useDisplayPreferences";
import { AppProviders } from "@/providers/AppProviders";

function RootNavigator() {
  const session = useSession();
  const navigation = resolveSessionNavigation(session.data, session.isPending, session.isError);
  const reduceMotion = useDisplayPreferences((preferences) => preferences.reduceMotion);
  if (navigation === "loading" || navigation === "unavailable") {
    return (
      <SafeAreaView className="flex-1 justify-center bg-background p-5">
        <ScreenState
          message={session.error?.message ?? "Checking your Planie session…"}
          loading={navigation === "loading"}
          error={navigation === "unavailable"}
          onRetry={
            navigation === "unavailable"
              ? () => {
                  void session.refetch();
                }
              : undefined
          }
        />
      </SafeAreaView>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false, animation: reduceMotion ? "none" : "default" }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={navigation === "anonymous"}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={navigation === "authenticated"}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="projects" />
        <Stack.Screen name="invite/[token]" options={{ headerShown: true, title: "Invitation" }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }} className="flex-1">
      <BottomSheetModalProvider>
        <AppProviders>
          <StatusBar style="dark" />
          <RootNavigator />
          <PortalHost />
        </AppProviders>
      </BottomSheetModalProvider>
    </GestureHandlerRootView>
  );
}

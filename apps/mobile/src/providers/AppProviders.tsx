import { DefaultTheme, ThemeProvider } from "expo-router/react-navigation";
import { useEffect, type PropsWithChildren } from "react";
import { AppState } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { focusManager, QueryClientProvider } from "@tanstack/react-query";
import { theme } from "@/constants/theme";
import { queryClient } from "@/lib/query/query-client";

const light = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: theme.colors.primaryText,
    background: theme.colors.background,
    card: theme.colors.surface,
    text: theme.colors.text,
    border: theme.colors.border,
  },
};

export function AppProviders({ children }: PropsWithChildren) {
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => {
      focusManager.setFocused(state === "active");
    });
    return () => {
      listener.remove();
    };
  }, []);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider value={light}>{children}</ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

import type { PropsWithChildren } from "react";
import { KeyboardAvoidingView, Platform, type KeyboardAvoidingViewProps } from "react-native";
import { cn } from "@/lib/utils";

export function KeyboardAvoidingContainer({
  children,
  className,
  behavior = Platform.OS === "ios" ? "padding" : "height",
  ...props
}: PropsWithChildren<KeyboardAvoidingViewProps>) {
  return (
    <KeyboardAvoidingView behavior={behavior} className={cn("flex-1", className)} {...props}>
      {children}
    </KeyboardAvoidingView>
  );
}

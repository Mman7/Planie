import { Ionicons } from "@expo/vector-icons";
import * as DialogPrimitive from "@rn-primitives/dialog";
import type * as React from "react";
import { View, type ViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "@/constants/theme";
import { cn } from "@/lib/utils";

const Sheet = DialogPrimitive.Root;
const SheetTrigger = DialogPrimitive.Trigger;
const SheetClose = DialogPrimitive.Close;
const SheetPortal = DialogPrimitive.Portal;

function SheetOverlay({
  className,
  children,
  ...props
}: DialogPrimitive.OverlayProps &
  React.RefAttributes<DialogPrimitive.OverlayRef> & {
    children?: React.ReactNode;
  }) {
  return (
    <DialogPrimitive.Overlay
      className={cn("absolute inset-0 z-50 justify-end bg-black/45", className)}
      {...props}
    >
      {children}
    </DialogPrimitive.Overlay>
  );
}

function SheetContent({
  className,
  portalHost,
  children,
  ...props
}: DialogPrimitive.ContentProps &
  React.RefAttributes<DialogPrimitive.ContentRef> & {
    portalHost?: string;
  }) {
  const insets = useSafeAreaInsets();

  return (
    <SheetPortal hostName={portalHost}>
      <SheetOverlay>
        <DialogPrimitive.Content
          style={{ paddingBottom: Math.max(insets.bottom, 20) }}
          className={cn(
            "z-50 w-full gap-4 rounded-t-[20px] border-t border-border bg-card px-5 pt-3 shadow-xl",
            className,
          )}
          {...props}
        >
          <View className="items-center pb-1">
            <View className="h-1 w-10 rounded-full bg-border" />
          </View>
          {children}
          <DialogPrimitive.Close
            accessibilityRole="button"
            accessibilityLabel="Close sheet"
            className="absolute right-4 top-4 rounded-md p-1 opacity-70 active:opacity-100"
            hitSlop={12}
          >
            <Ionicons name="close" size={18} color={colors.light.mutedForeground} />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </SheetOverlay>
    </SheetPortal>
  );
}

function SheetHeader({ className, ...props }: ViewProps) {
  return <View className={cn("flex-col gap-1 pr-6", className)} {...props} />;
}

function SheetFooter({ className, ...props }: ViewProps) {
  return (
    <View className={cn("flex-row items-center justify-end gap-2 pt-2", className)} {...props} />
  );
}

function SheetTitle({
  className,
  ...props
}: DialogPrimitive.TitleProps & React.RefAttributes<DialogPrimitive.TitleRef>) {
  return (
    <DialogPrimitive.Title
      className={cn("text-lg font-semibold text-foreground", className)}
      {...props}
    />
  );
}

function SheetDescription({
  className,
  ...props
}: DialogPrimitive.DescriptionProps & React.RefAttributes<DialogPrimitive.DescriptionRef>) {
  return (
    <DialogPrimitive.Description
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetOverlay,
  SheetPortal,
  SheetTitle,
  SheetTrigger,
};

import { Ionicons } from "@expo/vector-icons";
import * as DropdownMenuPrimitive from "@rn-primitives/dropdown-menu";
import type * as React from "react";
import { View } from "react-native";
import { colors } from "@/constants/theme";
import { cn } from "@/lib/utils";
import { TextClassContext } from "./text";

const DropdownMenu = DropdownMenuPrimitive.Root;
const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;
const DropdownMenuGroup = DropdownMenuPrimitive.Group;
const DropdownMenuPortal = DropdownMenuPrimitive.Portal;

function DropdownMenuContent({
  className,
  overlayClassName,
  portalHost,
  ...props
}: DropdownMenuPrimitive.ContentProps &
  React.RefAttributes<DropdownMenuPrimitive.ContentRef> & {
    overlayClassName?: string;
    portalHost?: string;
  }) {
  return (
    <DropdownMenuPortal hostName={portalHost}>
      <DropdownMenuPrimitive.Overlay className={cn("absolute inset-0 z-50", overlayClassName)}>
        <DropdownMenuPrimitive.Content
          className={cn(
            "z-50 min-w-[180px] overflow-hidden rounded-[12px] border border-border bg-popover p-1.5 shadow-md",
            className,
          )}
          {...props}
        />
      </DropdownMenuPrimitive.Overlay>
    </DropdownMenuPortal>
  );
}

function DropdownMenuItem({
  className,
  inset,
  variant = "default",
  ...props
}: DropdownMenuPrimitive.ItemProps &
  React.RefAttributes<DropdownMenuPrimitive.ItemRef> & {
    inset?: boolean;
    variant?: "default" | "destructive";
  }) {
  return (
    <TextClassContext.Provider
      value={cn(
        "text-sm font-medium text-popover-foreground",
        variant === "destructive" && "text-destructive",
      )}
    >
      <DropdownMenuPrimitive.Item
        className={cn(
          "min-h-[40px] flex-row items-center gap-2 rounded-[8px] px-3 py-2 active:bg-accent",
          inset && "pl-8",
          props.disabled && "opacity-50",
          className,
        )}
        {...props}
      />
    </TextClassContext.Provider>
  );
}

function DropdownMenuCheckboxItem({
  className,
  children,
  checked,
  ...props
}: Omit<DropdownMenuPrimitive.CheckboxItemProps, "children"> &
  React.RefAttributes<DropdownMenuPrimitive.CheckboxItemRef> & {
    children?: React.ReactNode;
  }) {
  return (
    <TextClassContext.Provider value="text-sm font-medium text-popover-foreground">
      <DropdownMenuPrimitive.CheckboxItem
        className={cn(
          "min-h-[40px] flex-row items-center rounded-[8px] py-2 pl-8 pr-3 active:bg-accent",
          props.disabled && "opacity-50",
          className,
        )}
        checked={checked}
        {...props}
      >
        <View className="absolute left-2.5 items-center justify-center">
          <DropdownMenuPrimitive.ItemIndicator>
            <Ionicons name="checkmark" size={15} color={colors.light.primary} />
          </DropdownMenuPrimitive.ItemIndicator>
        </View>
        {children}
      </DropdownMenuPrimitive.CheckboxItem>
    </TextClassContext.Provider>
  );
}

function DropdownMenuLabel({
  className,
  inset,
  ...props
}: DropdownMenuPrimitive.LabelProps &
  React.RefAttributes<DropdownMenuPrimitive.LabelRef> & {
    inset?: boolean;
  }) {
  return (
    <DropdownMenuPrimitive.Label
      className={cn(
        "px-3 py-1.5 text-xs font-semibold text-muted-foreground",
        inset && "pl-8",
        className,
      )}
      {...props}
    />
  );
}

function DropdownMenuSeparator({
  className,
  ...props
}: DropdownMenuPrimitive.SeparatorProps & React.RefAttributes<DropdownMenuPrimitive.SeparatorRef>) {
  return (
    <DropdownMenuPrimitive.Separator
      className={cn("-mx-1 my-1 h-[1px] bg-border", className)}
      {...props}
    />
  );
}

export {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
};

import { Ionicons } from "@expo/vector-icons";
import * as SelectPrimitive from "@rn-primitives/select";
import type * as React from "react";
import { ScrollView, View } from "react-native";
import { colors } from "@/constants/theme";
import { cn } from "@/lib/utils";
import { TextClassContext } from "./text";

type Option = SelectPrimitive.Option;

const Select = SelectPrimitive.Root;
const SelectGroup = SelectPrimitive.Group;
const SelectValue = SelectPrimitive.Value;

function SelectTrigger({
  className,
  children,
  ...props
}: SelectPrimitive.TriggerProps &
  React.RefAttributes<SelectPrimitive.TriggerRef> & {
    children?: React.ReactNode;
  }) {
  return (
    <SelectPrimitive.Trigger
      className={cn(
        "min-h-[46px] flex-row items-center justify-between gap-2 rounded-[10px] border border-input bg-card px-4 py-2",
        props.disabled && "opacity-50",
        className,
      )}
      {...props}
    >
      <TextClassContext.Provider value="text-[15px] text-foreground">
        {children}
      </TextClassContext.Provider>
      <Ionicons name="chevron-down" size={16} color={colors.light.mutedForeground} />
    </SelectPrimitive.Trigger>
  );
}

function SelectContent({
  className,
  children,
  position = "popper",
  portalHost,
  ...props
}: SelectPrimitive.ContentProps &
  React.RefAttributes<SelectPrimitive.ContentRef> & {
    portalHost?: string;
  }) {
  return (
    <SelectPrimitive.Portal hostName={portalHost}>
      <SelectPrimitive.Overlay className="absolute inset-0 z-50">
        <SelectPrimitive.Content
          position={position}
          className={cn(
            "z-50 min-w-[180px] overflow-hidden rounded-[12px] border border-border bg-popover p-1.5 shadow-md",
            className,
          )}
          {...props}
        >
          <ScrollView className="max-h-64">{children}</ScrollView>
        </SelectPrimitive.Content>
      </SelectPrimitive.Overlay>
    </SelectPrimitive.Portal>
  );
}

function SelectLabel({
  className,
  ...props
}: SelectPrimitive.LabelProps & React.RefAttributes<SelectPrimitive.LabelRef>) {
  return (
    <SelectPrimitive.Label
      className={cn("px-3 py-1.5 text-xs font-semibold text-muted-foreground", className)}
      {...props}
    />
  );
}

function SelectItem({
  className,
  ...props
}: SelectPrimitive.ItemProps & React.RefAttributes<SelectPrimitive.ItemRef>) {
  return (
    <SelectPrimitive.Item
      className={cn(
        "min-h-[42px] flex-row items-center rounded-[8px] py-2 pl-8 pr-3 active:bg-accent",
        props.disabled && "opacity-50",
        className,
      )}
      {...props}
    >
      <View className="absolute left-2.5 items-center justify-center">
        <SelectPrimitive.ItemIndicator>
          <Ionicons name="checkmark" size={15} color={colors.light.primary} />
        </SelectPrimitive.ItemIndicator>
      </View>
      <SelectPrimitive.ItemText className="text-[15px] text-popover-foreground" />
    </SelectPrimitive.Item>
  );
}

function SelectSeparator({
  className,
  ...props
}: SelectPrimitive.SeparatorProps & React.RefAttributes<SelectPrimitive.SeparatorRef>) {
  return (
    <SelectPrimitive.Separator
      className={cn("-mx-1 my-1 h-[1px] bg-border", className)}
      {...props}
    />
  );
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
  type Option,
};

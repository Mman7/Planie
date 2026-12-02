import * as TabsPrimitive from "@rn-primitives/tabs";
import type * as React from "react";
import { cn } from "@/lib/utils";
import { TextClassContext } from "./text";

function Tabs({
  className,
  ...props
}: TabsPrimitive.RootProps & React.RefAttributes<TabsPrimitive.RootRef>) {
  return <TabsPrimitive.Root className={cn("flex-col gap-3", className)} {...props} />;
}

function TabsList({
  className,
  ...props
}: TabsPrimitive.ListProps & React.RefAttributes<TabsPrimitive.ListRef>) {
  return (
    <TabsPrimitive.List
      className={cn("flex-row items-center rounded-[10px] bg-muted p-1", className)}
      {...props}
    />
  );
}

function TabsTrigger({
  className,
  ...props
}: TabsPrimitive.TriggerProps & React.RefAttributes<TabsPrimitive.TriggerRef>) {
  const { value } = TabsPrimitive.useRootContext();
  const isActive = value === props.value;
  return (
    <TextClassContext.Provider
      value={cn(
        "text-sm font-medium",
        isActive ? "font-semibold text-foreground" : "text-muted-foreground",
      )}
    >
      <TabsPrimitive.Trigger
        className={cn(
          "flex-1 flex-row items-center justify-center rounded-[8px] px-3 py-2",
          isActive && "bg-card shadow-sm",
          props.disabled && "opacity-50",
          className,
        )}
        {...props}
      />
    </TextClassContext.Provider>
  );
}

function TabsContent({
  className,
  ...props
}: TabsPrimitive.ContentProps & React.RefAttributes<TabsPrimitive.ContentRef>) {
  return <TabsPrimitive.Content className={cn("mt-1", className)} {...props} />;
}

export { Tabs, TabsContent, TabsList, TabsTrigger };

import type * as React from "react";
import { View, type ViewProps } from "react-native";
import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: ViewProps & React.RefAttributes<View>) {
  return <View className={cn("animate-pulse rounded-md bg-muted", className)} {...props} />;
}

export { Skeleton };

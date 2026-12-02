import type * as React from "react";
import { View, type ViewProps } from "react-native";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

type PageHeaderProps = ViewProps & {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
};

export function PageHeader({ title, subtitle, action, className, ...props }: PageHeaderProps) {
  return (
    <View className={cn("flex-row items-start justify-between gap-3", className)} {...props}>
      <View className="flex-1 gap-1">
        <Text role="heading" aria-level={1} className="text-[26px] font-bold text-foreground">
          {title}
        </Text>
        {subtitle ? <Text className="text-sm text-muted-foreground">{subtitle}</Text> : null}
      </View>
      {action ? <View className="shrink-0">{action}</View> : null}
    </View>
  );
}

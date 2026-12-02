import type { ComponentProps } from "react";
import { Text, TextInput, View } from "react-native";
import { theme } from "../../constants/theme";
import { cn } from "../../lib/utils";

type Props = ComponentProps<typeof TextInput> & {
  label: string;
  issue?: string;
};

export function TextField({ label, issue, className, style, ...input }: Props) {
  return (
    <View className="gap-1">
      <Text className="text-[13px] font-semibold text-foreground">{label}</Text>
      <TextInput
        {...input}
        accessibilityLabel={label}
        placeholderTextColor={theme.colors.muted}
        className={cn(
          "min-h-[48px] rounded-[10px] border border-border bg-card px-4 text-[15px] text-foreground",
          issue !== undefined && "border-destructive",
          className,
        )}
        style={style}
      />
      {issue ? (
        <Text accessibilityRole="alert" className="text-[13px] text-destructive">
          {issue}
        </Text>
      ) : null}
    </View>
  );
}

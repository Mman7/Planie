import type * as React from "react";
import { TextInput, type TextInputProps } from "react-native";
import { colors } from "@/constants/theme";
import { cn } from "@/lib/utils";

function Textarea({
  className,
  multiline = true,
  numberOfLines = 4,
  placeholderTextColor = colors.light.mutedForeground,
  textAlignVertical = "top",
  editable = true,
  ...props
}: TextInputProps & React.RefAttributes<TextInput>) {
  return (
    <TextInput
      editable={editable}
      multiline={multiline}
      numberOfLines={numberOfLines}
      textAlignVertical={textAlignVertical}
      placeholderTextColor={placeholderTextColor}
      className={cn(
        "min-h-[96px] w-full rounded-[10px] border border-input bg-card px-4 py-3 text-[15px] text-foreground",
        !editable && "opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };

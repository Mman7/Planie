import type * as React from "react";
import { TextInput, type TextInputProps } from "react-native";
import { colors } from "@/constants/theme";
import { cn } from "@/lib/utils";

function Input({
  className,
  placeholderTextColor = colors.light.mutedForeground,
  editable = true,
  ...props
}: TextInputProps & React.RefAttributes<TextInput>) {
  return (
    <TextInput
      editable={editable}
      placeholderTextColor={placeholderTextColor}
      className={cn(
        "min-h-[46px] w-full rounded-[10px] border border-input bg-card px-4 py-2 text-[15px] text-foreground",
        !editable && "opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { Input };

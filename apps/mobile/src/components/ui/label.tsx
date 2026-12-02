import * as LabelPrimitive from "@rn-primitives/label";
import type * as React from "react";
import { cn } from "@/lib/utils";

function Label({
  className,
  onPress,
  onLongPress,
  onPressIn,
  onPressOut,
  disabled,
  ...props
}: LabelPrimitive.TextProps & React.RefAttributes<LabelPrimitive.TextRef>) {
  return (
    <LabelPrimitive.Root
      className={cn("flex-row items-center gap-2", disabled && "opacity-50")}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      disabled={disabled}
    >
      <LabelPrimitive.Text
        className={cn("text-[13px] font-semibold text-foreground", className)}
        {...props}
      />
    </LabelPrimitive.Root>
  );
}

export { Label };

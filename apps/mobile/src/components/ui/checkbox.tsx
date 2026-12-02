import { Ionicons } from "@expo/vector-icons";
import * as CheckboxPrimitive from "@rn-primitives/checkbox";
import type * as React from "react";
import { colors } from "@/constants/theme";
import { cn } from "@/lib/utils";

function Checkbox({
  className,
  checked,
  disabled,
  ...props
}: CheckboxPrimitive.RootProps & React.RefAttributes<CheckboxPrimitive.RootRef>) {
  return (
    <CheckboxPrimitive.Root
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled: disabled ?? false }}
      checked={checked}
      disabled={disabled}
      className={cn(
        "size-5 shrink-0 items-center justify-center rounded-[5px] border border-border bg-card",
        checked && "border-primary bg-primary",
        disabled && "opacity-50",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator className="items-center justify-center">
        <Ionicons name="checkmark" size={14} color={colors.light.primaryForeground} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };

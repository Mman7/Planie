import * as SwitchPrimitive from "@rn-primitives/switch";
import type * as React from "react";
import { cn } from "@/lib/utils";

function Switch({
  className,
  checked,
  disabled,
  ...props
}: SwitchPrimitive.RootProps & React.RefAttributes<SwitchPrimitive.RootRef>) {
  return (
    <SwitchPrimitive.Root
      accessibilityRole="switch"
      accessibilityState={{ checked, disabled: disabled ?? false }}
      checked={checked}
      disabled={disabled}
      className={cn(
        "h-6 w-11 shrink-0 flex-row items-center rounded-full border-2 border-transparent p-0.5",
        checked ? "bg-primary" : "bg-muted",
        disabled && "opacity-50",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          "size-5 rounded-full bg-card shadow-sm",
          checked ? "translate-x-5" : "translate-x-0",
        )}
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };

import * as PopoverPrimitive from "@rn-primitives/popover";
import type * as React from "react";
import { cn } from "@/lib/utils";
import { TextClassContext } from "./text";

const Popover = PopoverPrimitive.Root;
const PopoverTrigger = PopoverPrimitive.Trigger;
const PopoverPortal = PopoverPrimitive.Portal;

function PopoverContent({
  className,
  align = "center",
  sideOffset = 6,
  portalHost,
  ...props
}: PopoverPrimitive.ContentProps &
  React.RefAttributes<PopoverPrimitive.ContentRef> & {
    portalHost?: string;
  }) {
  return (
    <PopoverPortal hostName={portalHost}>
      <PopoverPrimitive.Overlay className="absolute inset-0 z-50">
        <TextClassContext.Provider value="text-popover-foreground">
          <PopoverPrimitive.Content
            align={align}
            sideOffset={sideOffset}
            className={cn(
              "z-50 w-72 rounded-[14px] border border-border bg-popover p-4 shadow-md",
              className,
            )}
            {...props}
          />
        </TextClassContext.Provider>
      </PopoverPrimitive.Overlay>
    </PopoverPortal>
  );
}

export { Popover, PopoverContent, PopoverPortal, PopoverTrigger };

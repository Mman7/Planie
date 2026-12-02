import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";
import { Pressable } from "react-native";
import { cn } from "@/lib/utils";
import { Text, TextClassContext } from "./text";

const OUTLINE_STYLE = "bg-card border border-border";
const FOREGROUND_TEXT = "text-foreground";

const buttonVariants = cva(
  "group shrink-0 flex-row items-center justify-center gap-2 rounded-[10px] shadow-none active:opacity-85",
  {
    variants: {
      variant: {
        default: "bg-primary border border-primary",
        destructive: "bg-destructive border border-destructive",
        outline: OUTLINE_STYLE,
        secondary: OUTLINE_STYLE,
        ghost: "bg-transparent border border-transparent active:bg-accent",
        link: "bg-transparent border border-transparent",
      },
      size: {
        default: "min-h-[46px] px-4 py-2.5",
        sm: "min-h-[36px] rounded-[8px] px-3 py-1.5",
        lg: "min-h-[52px] rounded-[12px] px-6 py-3",
        icon: "h-[44px] w-[44px] p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

const buttonTextVariants = cva("text-[15px] font-semibold", {
  variants: {
    variant: {
      default: "text-primary-foreground",
      destructive: "text-destructive-foreground",
      outline: FOREGROUND_TEXT,
      secondary: FOREGROUND_TEXT,
      ghost: FOREGROUND_TEXT,
      link: "text-primary underline",
    },
    size: {
      default: "",
      sm: "text-sm",
      lg: "text-base",
      icon: "",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "default",
  },
});

type ButtonProps = Omit<React.ComponentProps<typeof Pressable>, "children"> &
  VariantProps<typeof buttonVariants> & {
    title?: string;
    secondary?: boolean;
    children?: React.ReactNode;
    textClassName?: string;
  };

function Button({
  className,
  textClassName,
  variant,
  size,
  title,
  secondary = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const resolvedVariant = variant ?? (secondary ? "secondary" : "default");
  const resolvedSize = size ?? "default";
  const textClass = buttonTextVariants({ variant: resolvedVariant, size: resolvedSize });

  return (
    <TextClassContext.Provider value={textClass}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: disabled ?? false }}
        disabled={disabled}
        className={cn(
          buttonVariants({ variant: resolvedVariant, size: resolvedSize }),
          disabled && "opacity-60",
          className,
        )}
        {...props}
      >
        {children ?? (title ? <Text className={cn(textClass, textClassName)}>{title}</Text> : null)}
      </Pressable>
    </TextClassContext.Provider>
  );
}

export { Button, buttonTextVariants, buttonVariants };
export type { ButtonProps };

import { Slot } from "@rn-primitives/slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Pressable, Text as RNText, View, type ViewProps } from "react-native";
import { cn } from "@/lib/utils";
import { Text, TextClassContext } from "./text";

const badgeVariants = cva(
  "self-start flex-row items-center justify-center rounded-full border px-2.5 py-1",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary",
        secondary: "border-transparent bg-secondary",
        destructive: "border-transparent bg-[#FDE8EB]",
        outline: "border-border bg-transparent",
        neutral: "border-transparent bg-[#F1EFF7]",
        primary: "border-transparent bg-[#EDE9FE]",
        success: "border-transparent bg-[#E6F4EE]",
        warning: "border-transparent bg-[#FEF3DC]",
        error: "border-transparent bg-[#FDE8EB]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

const badgeTextVariants = cva("text-xs font-semibold", {
  variants: {
    variant: {
      default: "text-primary-foreground",
      secondary: "text-secondary-foreground",
      destructive: "text-[#C5303E]",
      outline: "text-foreground",
      neutral: "text-muted-foreground",
      primary: "text-primary",
      success: "text-[#2D7A56]",
      warning: "text-[#9C6514]",
      error: "text-[#C5303E]",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

export enum BadgeTone {
  Neutral = "neutral",
  Primary = "primary",
  Success = "success",
  Warning = "warning",
  Error = "error",
}

type BadgeProps = ViewProps &
  VariantProps<typeof badgeVariants> & {
    asChild?: boolean;
    label?: string;
    tone?: BadgeTone;
  };

function Badge({ className, variant, tone, label, asChild, children, ...props }: BadgeProps) {
  const resolvedVariant = variant ?? tone ?? BadgeTone.Neutral;
  const Component = asChild ? Slot : View;
  const textClass = badgeTextVariants({ variant: resolvedVariant });

  return (
    <TextClassContext.Provider value={textClass}>
      <Component className={cn(badgeVariants({ variant: resolvedVariant }), className)} {...props}>
        {children ?? (label ? <Text className={textClass}>{label}</Text> : null)}
      </Component>
    </TextClassContext.Provider>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <View className="flex-row gap-[3px] rounded-[10px] bg-muted p-[3px]">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => {
              onChange(option.value);
            }}
            className={cn(
              "flex-1 items-center justify-center rounded-[9px] px-1.5 py-2",
              active && "bg-card",
            )}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
          >
            <RNText
              className={cn(
                "text-[13px] font-medium text-muted-foreground",
                active && "font-semibold text-primary",
              )}
            >
              {option.label}
            </RNText>
          </Pressable>
        );
      })}
    </View>
  );
}

export { Badge, badgeTextVariants, badgeVariants };
export type { BadgeProps };

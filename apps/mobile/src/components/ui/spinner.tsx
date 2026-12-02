import { ActivityIndicator, type ActivityIndicatorProps } from "react-native";
import { colors } from "@/constants/theme";

type SpinnerProps = ActivityIndicatorProps & {
  label?: string;
};

function Spinner({
  size = "small",
  color = colors.light.primary,
  label = "Loading",
  accessibilityLabel,
  ...props
}: SpinnerProps) {
  return (
    <ActivityIndicator
      size={size}
      color={color}
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel ?? label}
      {...props}
    />
  );
}

export { Spinner };
export type { SpinnerProps };

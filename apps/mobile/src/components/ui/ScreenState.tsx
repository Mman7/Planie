import { ActivityIndicator, Text, View } from "react-native";
import { theme } from "../../constants/theme";
import { cn } from "../../lib/utils";
import { Button } from "./Button";

type StateProps = {
  message: string;
  error?: boolean;
  loading?: boolean;
  onRetry?: () => void;
};

export function ScreenState({ message, error, loading, onRetry }: StateProps) {
  return (
    <View className="items-center gap-4 py-4">
      {loading ? (
        <ActivityIndicator color={theme.colors.primary} accessibilityLabel={message} />
      ) : null}
      <Text
        accessibilityRole={error ? "alert" : undefined}
        className={cn("text-center text-[15px] text-muted-foreground", error && "text-destructive")}
      >
        {message}
      </Text>
      {onRetry ? <Button title="Try again" onPress={onRetry} secondary /> : null}
    </View>
  );
}

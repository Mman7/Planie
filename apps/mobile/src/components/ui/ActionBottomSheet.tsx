import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetView,
  type BottomSheetBackdropProps,
} from "@gorhom/bottom-sheet";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useMemo, useRef } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { theme } from "@/constants/theme";
import { cn } from "@/lib/utils";

export interface ActionBottomSheetItem {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  destructive?: boolean;
  disabled?: boolean;
}

export function ActionBottomSheet({
  visible,
  title,
  subtitle,
  items,
  onClose,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  items: ActionBottomSheetItem[];
  onClose: () => void;
}) {
  const sheetRef = useRef<BottomSheet>(null);
  const snapPoints = useMemo(
    () => [Math.min((subtitle ? 180 : 160) + items.length * 56, 460)],
    [items.length, subtitle],
  );

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        disappearsOnIndex={-1}
        appearsOnIndex={0}
        pressBehavior="close"
      />
    ),
    [],
  );

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <BottomSheet
          ref={sheetRef}
          index={0}
          snapPoints={snapPoints}
          enablePanDownToClose
          onClose={onClose}
          backdropComponent={renderBackdrop}
          handleIndicatorStyle={{ backgroundColor: "#D4D2DF", width: 36 }}
          backgroundStyle={{ borderTopLeftRadius: 20, borderTopRightRadius: 20 }}
        >
          <BottomSheetView style={{ paddingBottom: 24 }}>
            <View className="border-b border-border px-5 pb-3 pt-1">
              <Text className="text-[15px] font-bold text-foreground">{title}</Text>
              {subtitle ? (
                <Text className="mt-0.5 text-[12px] text-muted-foreground">{subtitle}</Text>
              ) : null}
            </View>
            {items.map((item, index) => (
              <Pressable
                key={item.label}
                disabled={item.disabled}
                onPress={() => {
                  onClose();
                  item.onPress();
                }}
                className={cn(
                  "flex-row items-center gap-3 px-5 py-3.5 active:bg-muted/30",
                  index < items.length - 1 && "border-b border-border",
                  item.disabled && "opacity-40",
                )}
              >
                {item.icon ? (
                  <Ionicons
                    name={item.icon}
                    size={18}
                    color={item.destructive ? "#C5303E" : theme.colors.muted}
                  />
                ) : null}
                <Text
                  className={cn(
                    "text-[15px]",
                    item.destructive ? "text-destructive" : "text-foreground",
                  )}
                >
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </BottomSheetView>
        </BottomSheet>
      </GestureHandlerRootView>
    </Modal>
  );
}

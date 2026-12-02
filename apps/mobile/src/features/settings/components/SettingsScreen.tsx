import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { ScreenContainer } from "@/components/layout/ScreenContainer";
import { Badge, BadgeTone, SegmentedControl } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { theme } from "@/constants/theme";
import { cn } from "@/lib/utils";
import { useSession } from "@/features/auth/hooks/useSession";
import { signOut } from "@/features/auth/services/session";
import { useMobilePreferences } from "../hooks/useMobilePreferences";
import {
  changePassword,
  checkGeminiConnection,
  deleteAccount,
  updateProfileName,
} from "../services/account";

type SettingsTab =
  | "profile"
  | "workspace"
  | "working-time"
  | "calendar"
  | "ai-provider"
  | "notifications"
  | "account";

const TABS: readonly { id: SettingsTab; label: string }[] = [
  { id: "profile", label: "Profile" },
  { id: "workspace", label: "Workspace" },
  { id: "working-time", label: "Working time" },
  { id: "calendar", label: "Calendar" },
  { id: "ai-provider", label: "AI provider" },
  { id: "notifications", label: "Notifications" },
  { id: "account", label: "Account" },
];

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

const AI_TONE = {
  UNCHECKED: BadgeTone.Neutral,
  CONNECTED: BadgeTone.Success,
  FAILED: BadgeTone.Error,
} as const;

function SwitchRow({
  label,
  value,
  onValueChange,
}: {
  label: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
}) {
  return (
    <View className="flex-row items-center justify-between gap-3 px-4 py-3">
      <Text className="flex-1 text-[15px] text-foreground">{label}</Text>
      <Switch
        value={value}
        onValueChange={onValueChange}
        accessibilityLabel={label}
        trackColor={{ true: theme.colors.primary, false: theme.colors.border }}
      />
    </View>
  );
}

function ProfileCard() {
  const session = useSession();
  const user = session.data?.user;
  const [displayName, setDisplayName] = useState(user?.name ?? "");

  useEffect(() => {
    if (user?.name) setDisplayName(user.name);
  }, [user?.name]);

  const saveName = useMutation({
    mutationFn: () => updateProfileName(displayName),
    onSuccess: () => {
      void session.refetch();
      Alert.alert("Saved", "Display name updated.");
    },
    onError: (err) => {
      Alert.alert("Profile error", err.message);
    },
  });

  return (
    <View className="overflow-hidden rounded-[14px] border border-border bg-card">
      <Text className="px-4 py-3.5 text-base font-bold text-foreground">Profile</Text>
      <View className="flex-row items-center justify-between gap-3 border-t border-border px-4 py-3">
        <Text className="flex-1 text-[15px] text-foreground">Name</Text>
        <TextInput
          value={displayName}
          onChangeText={setDisplayName}
          onSubmitEditing={() => {
            if (displayName.trim()) saveName.mutate();
          }}
          className="min-w-[110px] rounded-lg border border-border px-3 py-1.5 text-center text-sm text-foreground"
        />
      </View>
      <View className="flex-row items-center justify-between gap-3 border-t border-border px-4 py-3">
        <Text className="flex-1 text-[15px] text-foreground">Email</Text>
        <Text className="max-w-[60%] text-[13px] text-muted-foreground" numberOfLines={1}>
          {user?.email ?? ""}
        </Text>
      </View>
    </View>
  );
}

function WorkingTimeCard() {
  const prefs = useMobilePreferences();
  const [selectedDays, setSelectedDays] = useState<number[]>([0, 1, 2, 3, 4]);
  const [breakEnabled, setBreakEnabled] = useState(false);

  function toggleDay(dayIdx: number) {
    setSelectedDays((prev) =>
      prev.includes(dayIdx) ? prev.filter((d) => d !== dayIdx) : [...prev, dayIdx].sort(),
    );
  }

  return (
    <View className="overflow-hidden rounded-[14px] border border-border bg-card">
      <Text className="px-4 py-3.5 text-base font-bold text-foreground">Working time</Text>
      <View className="flex-row items-center gap-3 border-t border-border px-4 py-3">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="flex-row gap-1.5"
        >
          {DAYS.map((day, idx) => {
            const active = selectedDays.includes(idx);
            return (
              <Pressable
                key={day}
                className={cn("rounded-md bg-[#F1EFF7] px-2.5 py-1.5", active && "bg-primary")}
                onPress={() => {
                  toggleDay(idx);
                }}
              >
                <Text
                  className={cn(
                    "text-xs font-semibold text-foreground",
                    active && "text-primary-foreground",
                  )}
                >
                  {day}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <View className="flex-row items-center justify-between gap-3 border-t border-border px-4 py-3">
        <Text className="flex-1 text-[15px] text-foreground">Start time</Text>
        <TextInput
          value={prefs.workStartTime}
          onChangeText={(workStartTime) => {
            prefs.setPreferences({ workStartTime });
          }}
          className="min-w-[110px] rounded-lg border border-border px-3 py-1.5 text-center text-sm text-foreground"
        />
      </View>
      <View className="flex-row items-center justify-between gap-3 border-t border-border px-4 py-3">
        <Text className="flex-1 text-[15px] text-foreground">End time</Text>
        <TextInput
          value={prefs.workEndTime}
          onChangeText={(workEndTime) => {
            prefs.setPreferences({ workEndTime });
          }}
          className="min-w-[110px] rounded-lg border border-border px-3 py-1.5 text-center text-sm text-foreground"
        />
      </View>
      <View className="border-t border-border">
        <SwitchRow label="Break time" value={breakEnabled} onValueChange={setBreakEnabled} />
      </View>
      <View className="border-t border-border px-4 py-3">
        <Text className="text-[13px] text-muted-foreground">
          {`${String(selectedDays.length)} days · ${prefs.workStartTime} – ${prefs.workEndTime}`}
        </Text>
      </View>
    </View>
  );
}

function PasswordSection() {
  const [showPwd, setShowPwd] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const updatePwd = useMutation({
    mutationFn: () => changePassword(currentPassword, newPassword),
    onSuccess: () => {
      setCurrentPassword("");
      setNewPassword("");
      setShowPwd(false);
      Alert.alert("Password changed", "Other sessions have been signed out.");
    },
    onError: (err) => {
      Alert.alert("Password error", err.message);
    },
  });
  return (
    <>
      <Button
        title={showPwd ? "Cancel password change" : "Change password"}
        secondary
        onPress={() => {
          setShowPwd((v) => !v);
        }}
      />
      {showPwd ? (
        <>
          <TextField
            label="Current password"
            secureTextEntry
            value={currentPassword}
            onChangeText={setCurrentPassword}
          />
          <TextField
            label="New password (8+ chars)"
            secureTextEntry
            value={newPassword}
            onChangeText={setNewPassword}
          />
          <Button
            title={updatePwd.isPending ? "Updating…" : "Update Password"}
            disabled={updatePwd.isPending || !currentPassword || newPassword.length < 8}
            onPress={() => {
              updatePwd.mutate();
            }}
          />
        </>
      ) : null}
    </>
  );
}

function DeleteAccountSection() {
  const [showDelete, setShowDelete] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const removeAccount = useMutation({
    mutationFn: () => deleteAccount(deletePassword, deleteConfirm),
    onError: (err) => {
      Alert.alert("Could not delete account", err.message);
    },
  });
  return (
    <>
      <Button
        title={showDelete ? "Cancel deletion" : "Delete account"}
        secondary
        onPress={() => {
          setShowDelete((v) => !v);
        }}
      />
      {showDelete ? (
        <>
          <TextField
            label="Password"
            secureTextEntry
            value={deletePassword}
            onChangeText={setDeletePassword}
          />
          <TextField
            label='Type "DELETE" to confirm'
            autoCapitalize="characters"
            value={deleteConfirm}
            onChangeText={setDeleteConfirm}
          />
          <Button
            title={removeAccount.isPending ? "Deleting…" : "Confirm Delete"}
            disabled={removeAccount.isPending || !deletePassword || deleteConfirm !== "DELETE"}
            onPress={() => {
              removeAccount.mutate();
            }}
          />
        </>
      ) : null}
    </>
  );
}
function AccountSection() {
  const logout = useMutation({
    mutationFn: signOut,
    onError: (error) => {
      Alert.alert("Signed out on this device", error.message);
    },
  });

  return (
    <View className="overflow-hidden rounded-[14px] border border-border bg-card">
      <Text className="px-4 py-3.5 text-base font-bold text-foreground">Account</Text>
      <View className="gap-2.5 border-t border-border p-4">
        <PasswordSection />
        <Button
          title="Sign out"
          onPress={() => {
            logout.mutate();
          }}
          disabled={logout.isPending}
          secondary
        />
        <DeleteAccountSection />
      </View>
    </View>
  );
}

function NotificationPreferences() {
  const prefs = useMobilePreferences();
  const [reduceMotion, setReduceMotion] = useState(false);

  return (
    <View className="overflow-hidden rounded-[14px] border border-border bg-card">
      <Text className="px-4 py-3.5 text-base font-bold text-foreground">
        Notifications & Motion
      </Text>
      <View className="border-t border-border">
        <SwitchRow
          label="In-app notifications"
          value={prefs.inAppEnabled}
          onValueChange={(inAppEnabled) => {
            prefs.setPreferences({ inAppEnabled });
          }}
        />
      </View>
      <View className="border-t border-border">
        <SwitchRow
          label="Due date reminders"
          value={prefs.dueDateRemindersEnabled}
          onValueChange={(dueDateRemindersEnabled) => {
            prefs.setPreferences({ dueDateRemindersEnabled });
          }}
        />
      </View>
      <View className="border-t border-border">
        <SwitchRow
          label="Weekly summary"
          value={prefs.weeklySummaryEnabled}
          onValueChange={(weeklySummaryEnabled) => {
            prefs.setPreferences({ weeklySummaryEnabled });
          }}
        />
      </View>
      <View className="border-t border-border">
        <SwitchRow
          label="Reduce navigation motion"
          value={reduceMotion}
          onValueChange={setReduceMotion}
        />
      </View>
    </View>
  );
}

function WorkspaceAndPreferences({ activeTab }: { activeTab: SettingsTab }) {
  const prefs = useMobilePreferences();
  const [aiStatus, setAiStatus] = useState<"UNCHECKED" | "CONNECTED" | "FAILED">("UNCHECKED");
  const testAi = useMutation({
    mutationFn: () => checkGeminiConnection(),
    onSuccess: () => {
      setAiStatus("CONNECTED");
    },
    onError: (err) => {
      setAiStatus("FAILED");
      Alert.alert("AI connection failed", err.message);
    },
  });

  if (activeTab === "workspace") {
    return (
      <View className="overflow-hidden rounded-[14px] border border-border bg-card">
        <Text className="px-4 py-3.5 text-base font-bold text-foreground">Workspace</Text>
        <View className="gap-2.5 border-t border-border p-4">
          <TextField
            label="Workspace name"
            value={prefs.workspaceName}
            onChangeText={(workspaceName) => {
              prefs.setPreferences({ workspaceName });
            }}
          />
          <SegmentedControl
            value={prefs.defaultTaskView}
            onChange={(defaultTaskView) => {
              prefs.setPreferences({ defaultTaskView });
            }}
            options={[
              { value: "LIST", label: "List" },
              { value: "BOARD", label: "Board" },
            ]}
          />
        </View>
      </View>
    );
  }
  if (activeTab === "calendar") {
    return (
      <View className="overflow-hidden rounded-[14px] border border-border bg-card">
        <Text className="px-4 py-3.5 text-base font-bold text-foreground">Calendar</Text>
        <View className="border-t border-border">
          <SwitchRow
            label="Show completed tasks"
            value={prefs.showCompletedTasks}
            onValueChange={(showCompletedTasks) => {
              prefs.setPreferences({ showCompletedTasks });
            }}
          />
        </View>
        <View className="border-t border-border">
          <SwitchRow
            label="Show weekends"
            value={prefs.showWeekends}
            onValueChange={(showWeekends) => {
              prefs.setPreferences({ showWeekends });
            }}
          />
        </View>
        <View className="border-t border-border">
          <SwitchRow
            label="Show milestones"
            value={prefs.showMilestones}
            onValueChange={(showMilestones) => {
              prefs.setPreferences({ showMilestones });
            }}
          />
        </View>
      </View>
    );
  }
  if (activeTab === "ai-provider") {
    return (
      <View className="overflow-hidden rounded-[14px] border border-border bg-card">
        <View className="flex-row items-center justify-between gap-3 px-4 py-3">
          <Text className="text-base font-bold text-foreground">AI provider</Text>
          <Badge label={aiStatus} tone={AI_TONE[aiStatus]} />
        </View>
        <View className="gap-2.5 border-t border-border p-4">
          <Button
            title={testAi.isPending ? "Checking…" : "Test Gemini Connection"}
            secondary
            disabled={testAi.isPending}
            onPress={() => {
              testAi.mutate();
            }}
          />
        </View>
      </View>
    );
  }
  if (activeTab === "notifications") {
    return <NotificationPreferences />;
  }
  return null;
}

export function SettingsScreen() {
  const [activeTab, setActiveTab] = useState<SettingsTab>("profile");

  return (
    <ScreenContainer title="Settings" subtitle="Manage your profile, workspace and preferences.">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="flex-row gap-2 py-0.5"
      >
        {TABS.map((tab) => {
          const active = tab.id === activeTab;
          return (
            <Pressable
              key={tab.id}
              className={cn(
                "rounded-[10px] border border-border bg-card px-3.5 py-2.5",
                active && "border-secondary bg-secondary",
              )}
              onPress={() => {
                setActiveTab(tab.id);
              }}
            >
              <Text
                className={cn(
                  "text-sm font-medium text-foreground",
                  active && "font-semibold text-primary",
                )}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {activeTab === "profile" ? (
        <>
          <ProfileCard />
          <WorkingTimeCard />
        </>
      ) : null}
      {activeTab === "working-time" ? <WorkingTimeCard /> : null}
      {activeTab === "account" ? <AccountSection /> : null}
      <WorkspaceAndPreferences activeTab={activeTab} />
    </ScreenContainer>
  );
}

import { request } from "../api";
import { updateDisplayName, type CurrentUser } from "../auth";
import { settingsSchema } from "./settings.schema";
import type { Settings } from "./settings.types";

export interface SettingsRepository {
  getSettings(): Settings;
  saveSettings(input: Settings): Promise<Settings>;
  checkGemini(): Promise<void>;
}

function getDetectedTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return "UTC";
  }
}

function createDefaultSettings(name: string, email: string): Settings {
  return {
    profile: { name, email },
    workspace: {
      name: "My Workspace",
      description: null,
      defaultProjectView: "GRID",
      defaultTaskView: "LIST",
    },
    workingTime: {
      workingDays: [0, 1, 2, 3, 4],
      startTime: "09:00",
      endTime: "17:00",
      breakEnabled: false,
      breakStart: null,
      breakEnd: null,
    },
    calendar: {
      timezone: getDetectedTimezone(),
      startOfWeek: "MONDAY",
      defaultView: "MONTH",
      showCompletedTasks: true,
      showWeekends: true,
      showMilestones: true,
      showTaskStartDates: true,
      showTaskDueDates: true,
    },
    notifications: {
      dueDateRemindersEnabled: true,
      reminderDaysBefore: [0, 1],
      weeklySummaryEnabled: true,
      weeklySummaryDay: 0,
      weeklySummaryTime: "09:00",
      inAppEnabled: true,
    },
  };
}

const preferencesSchema = settingsSchema.omit({ profile: true });

export function createDeviceSettingsRepository(user: CurrentUser): SettingsRepository {
  const key = `planie.preferences.v1.${user.id}`;
  let profile = { name: user.name, email: user.email };

  const readPreferences = () => {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? preferencesSchema.safeParse(JSON.parse(raw)).data : undefined;
    } catch {
      return undefined;
    }
  };

  return {
    getSettings() {
      return { ...createDefaultSettings(profile.name, profile.email), ...readPreferences() };
    },

    async saveSettings(input) {
      const { profile: validatedProfile, ...preferences } = settingsSchema.parse(input);
      if (validatedProfile.name !== profile.name) {
        await updateDisplayName(validatedProfile.name);
        profile = { ...profile, name: validatedProfile.name };
      }
      window.localStorage.setItem(key, JSON.stringify(preferences));
      return { ...preferences, profile };
    },

    async checkGemini() {
      await request("/api/ai/playground", {
        method: "POST",
        body: JSON.stringify({ prompt: "Reply with OK.", maxOutputTokens: 64 }),
      });
    },
  };
}

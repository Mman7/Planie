import { create } from "zustand";

export interface MobilePreferences {
  workspaceName: string;
  defaultProjectView: "GRID" | "LIST";
  defaultTaskView: "LIST" | "BOARD";
  workStartTime: string;
  workEndTime: string;
  startOfWeek: "MONDAY" | "SUNDAY" | "SATURDAY";
  showCompletedTasks: boolean;
  showWeekends: boolean;
  showMilestones: boolean;
  dueDateRemindersEnabled: boolean;
  weeklySummaryEnabled: boolean;
  inAppEnabled: boolean;
  setPreferences: (patch: Partial<Omit<MobilePreferences, "setPreferences">>) => void;
}

export const useMobilePreferences = create<MobilePreferences>((set) => ({
  workspaceName: "My Workspace",
  defaultProjectView: "GRID",
  defaultTaskView: "LIST",
  workStartTime: "09:00",
  workEndTime: "17:00",
  startOfWeek: "MONDAY",
  showCompletedTasks: true,
  showWeekends: true,
  showMilestones: true,
  dueDateRemindersEnabled: true,
  weeklySummaryEnabled: true,
  inAppEnabled: true,
  setPreferences: (patch) => {
    set((state) => ({ ...state, ...patch }));
  },
}));

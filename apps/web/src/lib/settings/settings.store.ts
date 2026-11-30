"use client";

import { create } from "zustand";
import type { AIConnectionStatus, Settings, SettingsSection } from "./settings.types";
import type { SettingsRepository } from "./settings.repository";

type SaveStatus = "idle" | "saving" | "success" | "error";

interface SettingsState {
  original: Settings | null;
  draft: Settings | null;
  loading: boolean;
  saveStatus: SaveStatus;
  saveError: string | null;
  activeSection: SettingsSection;
  geminiStatus: AIConnectionStatus;
  repository: SettingsRepository | null;
  loadSettings: (repository: SettingsRepository) => void;
  setActiveSection: (section: SettingsSection) => void;
  updateDraft: <K extends keyof Settings>(section: K, value: Partial<Settings[K]>) => void;
  isDirty: () => boolean;
  saveChanges: () => Promise<void>;
  checkGemini: () => Promise<void>;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  original: null,
  draft: null,
  loading: true,
  saveStatus: "idle",
  saveError: null,
  activeSection: "profile",
  geminiStatus: "UNCHECKED",
  repository: null,

  loadSettings(repository) {
    set({
      repository,
      loading: true,
      original: null,
      draft: null,
      saveStatus: "idle",
      saveError: null,
      geminiStatus: "UNCHECKED",
    });
    const settings = repository.getSettings();
    set({ original: settings, draft: structuredClone(settings), loading: false });
  },

  setActiveSection: (activeSection) => {
    set({ activeSection });
  },

  updateDraft(section, value) {
    const { draft, saveStatus } = get();
    if (!draft) return;
    set({
      draft: { ...draft, [section]: { ...draft[section], ...value } },
      saveStatus: saveStatus === "saving" ? "saving" : "idle",
      saveError: null,
    });
  },

  isDirty() {
    const { original, draft } = get();
    return JSON.stringify(original) !== JSON.stringify(draft);
  },

  async saveChanges() {
    const { repository, draft, saveStatus, isDirty } = get();
    if (!repository || !draft || saveStatus === "saving" || !isDirty()) return;
    set({ saveStatus: "saving", saveError: null });
    try {
      const saved = await repository.saveSettings(draft);
      if (get().repository !== repository) return;
      const currentDraft = get().draft;
      set({
        original: saved,
        draft: currentDraft === draft ? structuredClone(saved) : currentDraft,
        saveStatus: "success",
      });
    } catch (error) {
      if (get().repository !== repository) return;
      set({
        saveStatus: "error",
        saveError: error instanceof Error ? error.message : "Unable to save settings",
      });
    }
  },

  async checkGemini() {
    const { repository, geminiStatus } = get();
    if (!repository || geminiStatus === "CHECKING") return;
    set({ geminiStatus: "CHECKING" });
    try {
      await repository.checkGemini();
      if (get().repository === repository) set({ geminiStatus: "CONNECTED" });
    } catch {
      if (get().repository === repository) set({ geminiStatus: "FAILED" });
    }
  },
}));

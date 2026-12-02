import { create } from "zustand";

type DisplayPreferences = {
  reduceMotion: boolean;
  setReduceMotion: (value: boolean) => void;
};

export const useDisplayPreferences = create<DisplayPreferences>((set) => ({
  reduceMotion: false,
  setReduceMotion: (reduceMotion) => {
    set({ reduceMotion });
  },
}));

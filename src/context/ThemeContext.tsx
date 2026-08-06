import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import type { AppSettings } from "../types";

type Theme = "dark" | "light";

interface ThemeState {
  theme: Theme;
  initTheme: () => Promise<void>;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle("light", theme === "light");
  document.documentElement.classList.toggle("dark", theme === "dark");
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: "dark",

  initTheme: async () => {
    try {
      const settings = await invoke<AppSettings>("get_settings");
      const theme = settings.theme === "light" ? "light" : "dark";
      applyTheme(theme);
      set({ theme });
    } catch {
      applyTheme("dark");
    }
  },

  setTheme: (theme: Theme) => {
    applyTheme(theme);
    set({ theme });
    invoke("get_settings")
      .then((settings) => {
        const next = settings as AppSettings;
        return invoke("save_settings", { settings: { ...next, theme } });
      })
      .catch(() => {});
  },

  toggleTheme: () => {
    const next = get().theme === "dark" ? "light" : "dark";
    get().setTheme(next);
  },
}));

export function useTheme() {
  return useThemeStore();
}
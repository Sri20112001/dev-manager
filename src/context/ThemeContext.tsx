import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import type { AppSettings } from "../types";

type Theme = "dark" | "light";
type Accent = "cyan" | "teal" | "sky" | "blue" | "violet" | "rose" | "slate";

const ACCENTS: Accent[] = ["cyan", "teal", "sky", "blue", "violet", "rose", "slate"];

interface ThemeState {
  theme: Theme;
  accent: Accent;
  initTheme: () => Promise<void>;
  setTheme: (theme: Theme) => void;
  setAccent: (accent: Accent) => void;
  toggleTheme: () => void;
}

function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle("light", theme === "light");
  document.documentElement.classList.toggle("dark", theme === "dark");
}

function applyAccent(accent: Accent) {
  document.documentElement.setAttribute("data-accent", accent);
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: "dark",
  accent: "cyan",

  initTheme: async () => {
    try {
      const settings = await invoke<AppSettings>("get_settings");
      const theme: Theme = settings.theme === "light" ? "light" : "dark";
      const accent: Accent = ACCENTS.includes(settings.accent as Accent)
        ? (settings.accent as Accent)
        : "cyan";
      applyTheme(theme);
      applyAccent(accent);
      set({ theme, accent });
    } catch {
      applyTheme("dark");
      applyAccent("cyan");
    }
  },

  setTheme: (theme: Theme) => {
    applyTheme(theme);
    set({ theme });
    persist({ theme, accent: get().accent });
  },

  setAccent: (accent: Accent) => {
    applyAccent(accent);
    set({ accent });
    persist({ theme: get().theme, accent });
  },

  toggleTheme: () => {
    const next = get().theme === "dark" ? "light" : "dark";
    get().setTheme(next);
  },
}));

function persist({ theme, accent }: { theme: Theme; accent: Accent }) {
  invoke("get_settings")
    .then((settings) => {
      const next = settings as AppSettings;
      return invoke("save_settings", { settings: { ...next, theme, accent } });
    })
    .catch(() => {});
}

export function useTheme() {
  return useThemeStore();
}
import { useState, useEffect, useCallback, createContext, useContext, ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { AppSettings } from "../types";

type Theme = "dark" | "light";

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle("light", theme === "light");
  document.documentElement.classList.toggle("dark", theme === "dark");
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("dark");

  useEffect(() => {
    invoke<AppSettings>("get_settings")
      .then((settings) => {
        const t = settings.theme === "light" ? "light" : "dark";
        setThemeState(t);
        applyTheme(t);
      })
      .catch(() => applyTheme("dark"));
  }, []);

  const setTheme = useCallback((theme: Theme) => {
    setThemeState(theme);
    applyTheme(theme);
    invoke("get_settings")
      .then((settings) => {
        const next = settings as AppSettings;
        return invoke("save_settings", { settings: { ...next, theme } });
      })
      .catch(() => {});
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [theme, setTheme]);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}

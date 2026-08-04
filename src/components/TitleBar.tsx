import { useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { AppLogo } from "../icons/AppLogo";
import { useTheme } from "../context/ThemeContext";

export default function TitleBar() {
  const [maximized, setMaximized] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const win = getCurrentWindow();

  const toggleMaximize = async () => {
    await win.toggleMaximize();
    setMaximized(await win.isMaximized());
  };

  return (
    <div
      className="fixed top-0 left-0 right-0 h-9 z-50 flex items-center justify-between select-none bg-surface-container-low border-b border-outline-variant/50"
      data-tauri-drag-region
      onDoubleClick={toggleMaximize}
    >
      <div
        className="flex items-center gap-2 px-3 h-full"
        data-tauri-drag-region
      >
        <AppLogo/>
        <span className="text-xs font-semibold text-on-surface tracking-wide">
          Dev Server Manager
        </span>
      </div>

      <div className="flex items-center h-full">
        <button
          onClick={toggleTheme}
          className="w-11 h-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface transition-colors"
          aria-label="Toggle theme"
          title={`Toggle theme (${theme})`}
        >
          <span className="material-symbols-outlined text-[16px]">
            {theme === "dark" ? "light_mode" : "dark_mode"}
          </span>
        </button>
        <button
          onClick={() => win.minimize()}
          className="w-11 h-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface transition-colors"
          aria-label="Minimize"
          title="Minimize"
        >
          <span className="material-symbols-outlined text-[16px]">
            minimize
          </span>
        </button>
        <button
          onClick={toggleMaximize}
          className="w-11 h-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface transition-colors"
          aria-label={maximized ? "Restore" : "Maximize"}
          title={maximized ? "Restore" : "Maximize"}
        >
          <span className="material-symbols-outlined text-[14px]">
            {maximized ? "close_fullscreen" : "open_in_full"}
          </span>
        </button>
        <button
          onClick={() => win.close()}
          className="w-11 h-full flex items-center justify-center text-on-surface-variant hover:bg-error hover:text-on-primary transition-colors"
          aria-label="Close"
          title="Close"
        >
          <span className="material-symbols-outlined text-[16px]">close</span>
        </button>
      </div>
    </div>
  );
}

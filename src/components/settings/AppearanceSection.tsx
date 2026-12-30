import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useTheme } from "../../context/ThemeContext";
import SettingsSection from "./SettingsSection";
import SettingsButton from "./SettingsButton";
import TextField from "./TextField";
import { Palette, SlidersHorizontal, FolderArchive, Moon, Sun, Check, Activity, Cpu } from "../ui/icons";

export const ACCENTS = [
  { id: "cyan", label: "Cyan", swatch: "#06b6d4" },
  { id: "teal", label: "Teal", swatch: "#14b8a6" },
  { id: "sky", label: "Sky", swatch: "#0ea5e9" },
  { id: "blue", label: "Blue", swatch: "#3b82f6" },
  { id: "violet", label: "Violet", swatch: "#8b5cf6" },
  { id: "rose", label: "Rose", swatch: "#f43f5e" },
  { id: "slate", label: "Slate", swatch: "#64748b" },
] as const;

type AccentId = (typeof ACCENTS)[number]["id"];

interface AppearanceSectionProps {
  shortcut: string;
  onShortcutChange: (value: string) => void;
  autostart: boolean;
  onToggleAutostart: () => Promise<void>;
  onError: (message: string) => void;
}

export default function AppearanceSection({
  shortcut,
  onShortcutChange,
  autostart,
  onToggleAutostart,
  onError,
}: AppearanceSectionProps) {
  const { theme, accent, setTheme, setAccent } = useTheme();
  const [logsDir, setLogsDir] = useState<string | null>(null);

  useEffect(() => {
    invoke<string>("get_logs_dir")
      .then(setLogsDir)
      .catch(() => setLogsDir(null));
  }, []);

  return (
    <>
      <SettingsSection icon={Palette} title="Interface" description="Visual style for the workspace.">
        <div className="flex flex-col gap-md">
          <div className="flex items-center justify-between gap-md">
            <span className="font-body-sm text-on-surface-variant">Theme</span>
            <div className="flex items-center bg-surface-container-lowest border border-outline-variant/40 rounded-xl p-1 gap-1">
              {(["dark", "light"] as const).map((t) => {
                const isSelected = theme === t;
                return (
                  <button
                    key={t}
                    onClick={() => setTheme(t)}
                    className={`flex items-center gap-1.5 px-lg py-1.5 rounded-lg font-label-md text-label-md transition-all ${
                      isSelected ? "bg-primary text-on-primary font-semibold" : "text-on-surface-variant hover:text-on-surface"
                    }`}
                  >
                    {t === "dark" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                    {t === "dark" ? "Dark" : "Light"}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-md border-t border-outline-variant/30 pt-md">
            <span className="font-body-sm text-on-surface-variant">Accent</span>
            <div className="flex items-center gap-1.5">
              {ACCENTS.map((a) => {
                const isSelected = accent === a.id;
                return (
                  <button
                    key={a.id}
                    onClick={() => setAccent(a.id as AccentId)}
                    title={a.label}
                    className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform hover:scale-110 ${
                      isSelected ? "ring-2 ring-primary ring-offset-2 ring-offset-surface" : "ring-1 ring-black/20"
                    }`}
                    style={{ backgroundColor: a.swatch }}
                  >
                    {isSelected && <Check className="w-4 h-4 text-black/70" />}
                  </button>
                );
              })}
            </div>
          </div>

          <AccentPreview />
        </div>
      </SettingsSection>

      <SettingsSection icon={SlidersHorizontal} iconTone="text-secondary" title="System" description="OS integration and application data.">
        <div className="flex flex-col">
          <div className="flex items-center justify-between gap-md py-sm">
            <div>
              <p className="font-body-md text-on-surface font-medium">Launch at startup</p>
              <p className="font-body-sm text-on-surface-variant">Start DevDock when you log in.</p>
            </div>
            <button
              role="switch"
              aria-checked={autostart}
              onClick={onToggleAutostart}
              className={`w-12 h-6 rounded-full transition-colors relative shrink-0 p-0.5 ${
                autostart ? "bg-primary" : "bg-surface-variant border border-outline-variant"
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  autostart ? "translate-x-6" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-md py-sm border-t border-outline-variant/30">
            <div className="min-w-0">
              <p className="font-body-md text-on-surface font-medium">Show DevDock shortcut</p>
              <p className="font-body-sm text-on-surface-variant">
                Works from any app, for example Ctrl+Alt+D. Leave empty to turn it off.
              </p>
            </div>
            <TextField
              value={shortcut}
              onChange={onShortcutChange}
              placeholder="Off"
              className="w-40 shrink-0 font-code-sm"
            />
          </div>

          <div className="flex items-center justify-between gap-md py-sm border-t border-outline-variant/30">
            <div className="min-w-0">
              <p className="font-body-md text-on-surface font-medium">Application logs</p>
              <p className="font-code-sm text-code-sm text-on-surface-variant/70 truncate max-w-[320px]">
                {logsDir ?? "Loading logs directory..."}
              </p>
            </div>
            <SettingsButton
              icon={FolderArchive}
              onClick={() => invoke("open_logs_folder").catch((e) => onError(`Error: ${e}`))}
            >
              Open Folder
            </SettingsButton>
          </div>
        </div>
      </SettingsSection>
    </>
  );
}

function AccentPreview() {
  const { theme } = useTheme();
  const dark = theme === "dark";
  const bg = dark ? "#101014" : "#ffffff";
  const border = dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)";
  const text = dark ? "#e4e4e7" : "#18181b";
  const muted = dark ? "#71717a" : "#71717a";

  return (
    <div className="border-t border-outline-variant/30 pt-md">
      <p className="font-body-sm text-on-surface-variant mb-2">Preview</p>
      <div
        className="relative overflow-hidden rounded-xl border p-4 flex flex-col gap-3"
        style={{ backgroundColor: bg, borderColor: border }}
      >
        <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-primary/20 blur-3xl" />
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className="flex h-6 w-6 items-center justify-center rounded-md"
              style={{ backgroundColor: "rgb(var(--primary))", color: "rgb(var(--on-primary))" }}
            >
              <Activity className="w-3.5 h-3.5" />
            </span>
            <span className="text-xs font-semibold" style={{ color: text }}>
              DevDock
            </span>
          </div>
          <span
            className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
            style={{ backgroundColor: "rgb(var(--primary))", color: "rgb(var(--on-primary))" }}
          >
            Primary
          </span>
        </div>
        <div className="flex items-end gap-2">
          {[70, 45, 90, 30, 60, 80, 50, 75, 40, 65].map((h, i) => (
            <div
              key={i}
              className="flex-1 rounded-t-sm"
              style={{
                height: `${h * 0.3 + 10}px`,
                background: `color-mix(in srgb, rgb(var(--primary)) ${h}%, transparent)`,
              }}
            />
          ))}
        </div>
        <div className="flex items-center justify-between">
          <span
            className="flex items-center gap-1.5 text-[10px] font-code-sm px-2 py-1 rounded-md"
            style={{ backgroundColor: "color-mix(in srgb, rgb(var(--primary)) 12%, transparent)", color: "rgb(var(--primary))" }}
          >
            <Cpu className="w-3 h-3" />
            CPU 42%
          </span>
          <span className="text-[10px]" style={{ color: muted }}>
            {dark ? "Dark mode" : "Light mode"}
          </span>
        </div>
      </div>
    </div>
  );
}
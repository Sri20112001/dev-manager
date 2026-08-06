import { invoke } from "@tauri-apps/api/core";
import { useTheme } from "../../context/ThemeContext";
import SettingsSection from "./SettingsSection";
import SettingsButton from "./SettingsButton";
import { Palette, SlidersHorizontal, FolderArchive, Moon, Sun, CheckCircle2 } from "../ui/icons";

interface AppearanceSectionProps {
  autostart: boolean;
  onToggleAutostart: () => Promise<void>;
  onError: (message: string) => void;
}

export default function AppearanceSection({ autostart, onToggleAutostart, onError }: AppearanceSectionProps) {
  const { theme, setTheme } = useTheme();

  return (
    <>
      <SettingsSection icon={Palette} title="Interface Theme" description="Select workspace visual style.">
        <div className="grid grid-cols-2 gap-md pt-xs">
          {(["dark", "light"] as const).map((t) => {
            const isSelected = theme === t;
            return (
              <button
                key={t}
                onClick={() => setTheme(t)}
                className={`flex items-center justify-between p-md rounded-xl border-2 transition-all ${
                  isSelected
                    ? "border-primary bg-primary-container/20 text-on-surface"
                    : "border-outline-variant/30 bg-surface-container-lowest text-on-surface-variant hover:border-outline-variant"
                }`}
              >
                <div className="flex items-center gap-md">
                  {t === "dark" ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
                  <span className="font-title-sm capitalize font-medium">{t} Mode</span>
                </div>
                {isSelected && (
                  <CheckCircle2 className="text-primary w-[18px] h-[18px]" />
                )}
              </button>
            );
          })}
        </div>
      </SettingsSection>

      <SettingsSection
        icon={SlidersHorizontal}
        iconTone="text-secondary"
        title="System Options"
        description="Configure system integration and application logs."
      >
        <div className="flex items-center justify-between py-xs">
          <div>
            <p className="font-body-md text-on-surface font-medium">Launch at Startup</p>
            <p className="font-body-sm text-on-surface-variant">Start Dev Server Manager when Windows logs in.</p>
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

        <div className="flex items-center justify-between pt-md border-t border-outline-variant/30">
          <div>
            <p className="font-body-md text-on-surface font-medium">Application Logs</p>
            <p className="font-body-sm text-on-surface-variant">Access raw terminal outputs saved to disk.</p>
          </div>
          <SettingsButton
            icon={FolderArchive}
            onClick={() => invoke("open_logs_folder").catch((e) => onError(`Error: ${e}`))}
          >
            Open Logs Folder
          </SettingsButton>
        </div>
      </SettingsSection>
    </>
  );
}
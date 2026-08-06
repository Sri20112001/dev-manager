import { useState } from "react";
import type { AppSettings } from "../../types";
import SettingsSection from "./SettingsSection";
import SettingsButton from "./SettingsButton";
import TextField from "./TextField";
import EmptyHint from "./EmptyHint";
import { Power, X } from "../ui/icons";

interface AutoStartSectionProps {
  settings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
}

export default function AutoStartSection({ settings, setSettings }: AutoStartSectionProps) {
  const [autoName, setAutoName] = useState("");

  const addAutoStart = () => {
    const v = autoName.trim();
    if (!v || settings.auto_start.includes(v)) return;
    setSettings((s) => ({ ...s, auto_start: [...s.auto_start, v] }));
    setAutoName("");
  };

  const removeAutoStart = (name: string) => {
    setSettings((s) => ({ ...s, auto_start: s.auto_start.filter((n) => n !== name) }));
  };

  return (
    <SettingsSection
      icon={Power}
      iconTone="text-secondary"
      title="Auto-Start Services"
      description="Servers launched automatically on app startup."
    >
      {settings.auto_start.length > 0 ? (
        <div className="flex flex-wrap gap-xs">
          {settings.auto_start.map((name) => (
            <div
              key={name}
              className="flex items-center gap-xs bg-surface-container-lowest px-md py-1.5 rounded-xl border border-outline-variant/40"
            >
              <span className="font-body-sm text-on-surface font-medium">{name}</span>
              <button
                onClick={() => removeAutoStart(name)}
                className="p-1 text-on-surface-variant hover:text-error hover:bg-error/10 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <EmptyHint>No projects configured for automatic execution.</EmptyHint>
      )}

      <div className="flex gap-xs pt-xs">
        <TextField value={autoName} onChange={setAutoName} onEnter={addAutoStart} placeholder="Target project name" className="flex-1" />
        <SettingsButton onClick={addAutoStart}>Add Project</SettingsButton>
      </div>
    </SettingsSection>
  );
}
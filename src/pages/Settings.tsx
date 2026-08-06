import { useState, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { AppSettings } from "../types";
import SettingsTabs, { SettingsTab } from "../components/settings/SettingsTabs";
import ScanningSection from "../components/settings/ScanningSection";
import PortMappingsSection from "../components/settings/PortMappingsSection";
import AutoStartSection from "../components/settings/AutoStartSection";
import AppearanceSection from "../components/settings/AppearanceSection";
import SettingsFooter from "../components/settings/SettingsFooter";

type SettingsMessage = { type: "error" | "success"; text: string } | null;

const DEFAULT_SETTINGS: AppSettings = {
  scan_directories: [],
  port_mappings: {},
  auto_start: [],
  overrides: {},
  theme: "light",
  exclude_directories: [],
};

export default function Settings() {
  const [activeTab, setActiveTab] = useState<SettingsTab>("scanning");
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<SettingsMessage>(null);
  const [autostart, setAutostart] = useState(false);

  useEffect(() => {
    invoke<AppSettings>("get_settings")
      .then(setSettings)
      .catch(console.error);
    invoke<boolean>("is_autostart_enabled")
      .then(setAutostart)
      .catch(() => setAutostart(false));
  }, []);

  const save = useCallback(async () => {
    setSaving(true);
    setMessage(null);
    try {
      await invoke("save_settings", { settings });
      setMessage({ type: "success", text: "Settings saved successfully." });
    } catch (e) {
      setMessage({ type: "error", text: `Failed to save: ${e}` });
    }
    setSaving(false);
  }, [settings]);

  const toggleAutostart = async () => {
    const next = !autostart;
    try {
      await invoke("set_autostart", { enabled: next });
      setAutostart(next);
    } catch (e) {
      setMessage({ type: "error", text: `Autostart change failed: ${e}` });
    }
  };

  return (
    <div className="flex flex-col gap-lg">
      <div className="flex items-center justify-between pb-md border-b border-outline-variant/30">
        <div>
          <h2 className="font-headline-md text-headline-md text-on-surface font-bold tracking-tight">Settings</h2>
          <p className="font-body-sm text-on-surface-variant">
            Manage project discovery paths, static port rules, and desktop environment options.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-xl items-start">
        <SettingsTabs active={activeTab} onChange={setActiveTab} />

        <div className="md:col-span-3 flex flex-col gap-xl">
          {activeTab === "scanning" && <ScanningSection settings={settings} setSettings={setSettings} />}
          {activeTab === "ports" && <PortMappingsSection settings={settings} setSettings={setSettings} />}
          {activeTab === "autostart" && <AutoStartSection settings={settings} setSettings={setSettings} />}
          {activeTab === "appearance" && (
            <AppearanceSection autostart={autostart} onToggleAutostart={toggleAutostart} onError={(text) => setMessage({ type: "error", text })} />
          )}
        </div>
      </div>

      <SettingsFooter saving={saving} message={message} onSave={save} />
    </div>
  );
}
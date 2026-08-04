import { useState, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { useTheme } from "../context/ThemeContext";
import type { AppSettings } from "../types";
import SettingsSection from "../components/settings/SettingsSection";
import SettingsButton from "../components/settings/SettingsButton";
import ListItem from "../components/settings/ListItem";
import EmptyHint from "../components/settings/EmptyHint";
import TextField from "../components/settings/TextField";

type SettingsTab = "scanning" | "ports" | "autostart" | "appearance";

const DEFAULT_SETTINGS: AppSettings = {
  scan_directories: [],
  port_mappings: {},
  auto_start: [],
  overrides: {},
  theme: "dark",
  exclude_directories: [],
};

const TABS: { id: SettingsTab; label: string; icon: string }[] = [
  { id: "scanning", label: "Directories", icon: "folder_open" },
  { id: "ports", label: "Port Mappings", icon: "router" },
  { id: "autostart", label: "Auto-Start", icon: "power_settings_new" },
  { id: "appearance", label: "System & Theme", icon: "tune" },
];

export default function Settings() {
  const [activeTab, setActiveTab] = useState<SettingsTab>("scanning");
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const { theme, setTheme } = useTheme();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);

  const [newDir, setNewDir] = useState("");
  const [newExclude, setNewExclude] = useState("");
  const [newKey, setNewKey] = useState("");
  const [newPort, setNewPort] = useState("");
  const [autoName, setAutoName] = useState("");
  const [autostart, setAutostart] = useState(false);

  useEffect(() => {
    invoke<AppSettings>("get_settings").then(setSettings).catch(console.error);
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

  const addToList = (field: "scan_directories" | "exclude_directories" | "auto_start", value: string, clear: (v: string) => void) => {
    const v = value.trim();
    if (!v || settings[field].includes(v)) return;
    setSettings((s) => ({ ...s, [field]: [...s[field], v] }));
    clear("");
  };

  const addDir = () => addToList("scan_directories", newDir, setNewDir);
  const addExclude = () => addToList("exclude_directories", newExclude, setNewExclude);
  const addAutoStart = () => addToList("auto_start", autoName, setAutoName);

  const removeFromList = (field: "scan_directories" | "exclude_directories" | "auto_start", value: string) => {
    setSettings((s) => ({ ...s, [field]: s[field].filter((v) => v !== value) }));
  };

  const handleBrowseFolder = async (target: "scan" | "exclude") => {
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: target === "scan" ? "Select Projects Directory" : "Select Folder to Exclude",
      });
      if (selected && typeof selected === "string") {
        addToList(target === "scan" ? "scan_directories" : "exclude_directories", selected, () => {});
      }
    } catch (err) {
      console.error("Directory pick failed:", err);
    }
  };

  const addMapping = () => {
    if (!newKey || !newPort) return;
    const port = parseInt(newPort, 10);
    if (isNaN(port)) return;
    setSettings((s) => ({ ...s, port_mappings: { ...s.port_mappings, [newKey]: port } }));
    setNewKey("");
    setNewPort("");
  };

  const removeMapping = (key: string) => {
    const { [key]: _, ...rest } = settings.port_mappings;
    setSettings((s) => ({ ...s, port_mappings: rest }));
  };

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
    <div className="flex flex-col gap-lg py-6">
      <div className="flex items-center justify-between pb-md border-b border-outline-variant/30">
        <div>
          <h2 className="font-headline-md text-headline-md text-on-surface font-bold tracking-tight">Settings</h2>
          <p className="font-body-sm text-on-surface-variant">
            Manage project discovery paths, static port rules, and desktop environment options.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-xl items-start">
        <nav className="flex flex-row md:flex-col gap-xs bg-surface-container-low p-2 rounded-2xl border border-outline-variant/40 sticky top-4">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-md px-md py-3 rounded-xl font-label-md text-label-md transition-all text-left ${
                  isActive
                    ? "bg-primary text-on-primary font-semibold shadow-sm"
                    : "text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                }`}
              >
                <span className="material-symbols-outlined text-[20px]">{tab.icon}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="md:col-span-3 flex flex-col gap-xl">
          {activeTab === "scanning" && (
            <>
              <SettingsSection
                icon="folder_open"
                title="Scan Folders"
                description="Directories inspected during project detection."
              >
                {settings.scan_directories.length > 0 ? (
                  <div className="flex flex-col gap-xs">
                    {settings.scan_directories.map((dir) => (
                      <ListItem key={dir} onRemove={() => removeFromList("scan_directories", dir)}>
                        <span className="font-code-sm text-code-sm text-on-surface truncate">{dir}</span>
                      </ListItem>
                    ))}
                  </div>
                ) : (
                  <EmptyHint>No custom directories configured. Using app default parent path.</EmptyHint>
                )}

                <div className="flex gap-xs pt-xs">
                  <TextField value={newDir} onChange={setNewDir} onEnter={addDir} placeholder="Path (e.g. D:\Projects)" className="flex-1" />
                  <SettingsButton icon="folder" onClick={() => handleBrowseFolder("scan")}>
                    Browse
                  </SettingsButton>
                  <SettingsButton tone="primary" onClick={addDir}>
                    Add
                  </SettingsButton>
                </div>
              </SettingsSection>

              <SettingsSection
                icon="block"
                iconTone="text-error"
                title="Excluded Paths"
                description="Folders ignored during directory scanning."
              >
                {settings.exclude_directories.length > 0 ? (
                  <div className="flex flex-col gap-xs">
                    {settings.exclude_directories.map((dir) => (
                      <ListItem key={dir} hoverTone="hover:border-error/40" onRemove={() => removeFromList("exclude_directories", dir)}>
                        <span className="font-code-sm text-code-sm text-on-surface truncate">{dir}</span>
                      </ListItem>
                    ))}
                  </div>
                ) : (
                  <EmptyHint>No folders excluded.</EmptyHint>
                )}

                <div className="flex gap-xs pt-xs">
                  <TextField value={newExclude} onChange={setNewExclude} onEnter={addExclude} placeholder="Folder path to exclude" className="flex-1" />
                  <SettingsButton icon="folder_off" onClick={() => handleBrowseFolder("exclude")}>
                    Browse
                  </SettingsButton>
                  <SettingsButton tone="primary" onClick={addExclude}>
                    Exclude
                  </SettingsButton>
                </div>
              </SettingsSection>
            </>
          )}

          {activeTab === "ports" && (
            <SettingsSection
              icon="router"
              iconTone="text-tertiary"
              title="Static Port Overrides"
              description="Assign hardcoded ports to projects instead of auto-detection."
            >
              {Object.entries(settings.port_mappings).length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-xs">
                  {Object.entries(settings.port_mappings).map(([key, port]) => (
                    <ListItem key={key} onRemove={() => removeMapping(key)}>
                      <span className="font-body-md font-medium text-on-surface truncate">{key}</span>
                      <span className="bg-primary-container/30 text-primary px-2 py-0.5 rounded font-code-sm text-code-sm font-semibold ml-auto">
                        :{port}
                      </span>
                    </ListItem>
                  ))}
                </div>
              ) : (
                <EmptyHint>No port overrides set.</EmptyHint>
              )}

              <div className="flex flex-col sm:flex-row gap-xs pt-xs">
                <TextField value={newKey} onChange={setNewKey} placeholder="Project name" className="flex-1" />
                <TextField value={newPort} onChange={setNewPort} onEnter={addMapping} placeholder="Port" type="number" className="w-full sm:w-28" />
                <SettingsButton onClick={addMapping}>Add Mapping</SettingsButton>
              </div>
            </SettingsSection>
          )}

          {activeTab === "autostart" && (
            <SettingsSection
              icon="power_settings_new"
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
                        onClick={() => removeFromList("auto_start", name)}
                        className="p-1 text-on-surface-variant hover:text-error hover:bg-error/10 rounded-lg transition-colors"
                      >
                        <span className="material-symbols-outlined text-[16px]">close</span>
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
          )}

          {activeTab === "appearance" && (
            <>
              <SettingsSection icon="palette" title="Interface Theme" description="Select workspace visual style.">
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
                          <span className="material-symbols-outlined text-[20px]">
                            {t === "dark" ? "dark_mode" : "light_mode"}
                          </span>
                          <span className="font-title-sm capitalize font-medium">{t} Mode</span>
                        </div>
                        {isSelected && (
                          <span className="material-symbols-outlined text-primary text-[18px]">check_circle</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </SettingsSection>

              <SettingsSection
                icon="tune"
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
                    onClick={toggleAutostart}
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
                    icon="folder_zip"
                    onClick={() =>
                      invoke("open_logs_folder").catch((e) => setMessage({ type: "error", text: `Error: ${e}` }))
                    }
                  >
                    Open Logs Folder
                  </SettingsButton>
                </div>
              </SettingsSection>
            </>
          )}
        </div>
      </div>

      <div className="fixed bottom-0 left-0 right-0 p-md bg-surface/90 backdrop-blur-md border-t border-outline-variant/30 flex items-center justify-end z-20">
        <div className="w-full flex items-center justify-between gap-md px-xs">
          <div>
            {message && (
              <span
                className={`font-body-sm flex items-center gap-xs ${
                  message.type === "error" ? "text-error" : "text-tertiary"
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {message.type === "error" ? "error" : "check_circle"}
                </span>
                {message.text}
              </span>
            )}
          </div>
          <button
            onClick={save}
            disabled={saving}
            className="bg-primary text-on-primary font-label-md text-label-md px-xl py-2.5 rounded-xl hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50 shadow-sm flex items-center gap-xs font-semibold"
          >
            {saving ? (
              <>
                <span className="material-symbols-outlined text-[18px] animate-spin">progress_activity</span>
                Saving...
              </>
            ) : (
              <>
                <span className="material-symbols-outlined text-[18px]">save</span>
                Save Preferences
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
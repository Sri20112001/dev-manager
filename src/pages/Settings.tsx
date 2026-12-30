import { useCallback, useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useTheme } from "../context/ThemeContext";
import { useProjects } from "../context/ProjectsContext";
import { useSettingsEditor } from "../hooks/useSettingsEditor";
import { useBridgeStatus } from "../hooks/useBridgeStatus";
import SettingsTabs, { SettingsTab, SettingsNavGroup } from "../components/settings/SettingsTabs";
import ScanningSection from "../components/settings/ScanningSection";
import PortMappingsSection from "../components/settings/PortMappingsSection";
import AutoStartSection from "../components/settings/AutoStartSection";
import SequencesSection from "../components/settings/SequencesSection";
import AppearanceSection from "../components/settings/AppearanceSection";
import CompanionSection from "../components/settings/CompanionSection";
import SettingsFooter from "../components/settings/SettingsFooter";
import { Cable, FolderOpen, Router, Play, Palette, Layers, Loader2 } from "../components/ui/icons";

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export default function Settings() {
  const { settings, persisted, isDirty, saving, message, autostart, setAutostart, update, save, reset, notify } =
    useSettingsEditor();
  const { theme, accent } = useTheme();
  const { projects } = useProjects();
  const bridge = useBridgeStatus();
  const [activeTab, setActiveTab] = useState<SettingsTab>("scanning");

  const navGroups: SettingsNavGroup[] = useMemo(
    () => [
      {
        label: "Workspace",
        items: [
          {
            id: "scanning",
            label: "Scanning",
            icon: FolderOpen,
            meta: `${settings?.scan_directories.length ?? 0} roots · ${projects.length} projects`,
          },
          {
            id: "ports",
            label: "Ports",
            icon: Router,
            meta: `${Object.keys(settings?.port_mappings ?? {}).length} overrides`,
          },
        ],
      },
      {
        label: "Runtime",
        items: [
          {
            id: "autostart",
            label: "Auto-start",
            icon: Play,
            meta: `${settings?.auto_start.length ?? 0} services`,
          },
          {
            id: "sequences",
            label: "Sequences",
            icon: Layers,
            meta: `${Object.keys(settings?.sequences ?? {}).length} saved`,
          },
        ],
      },
      {
        label: "System",
        items: [
          {
            id: "appearance",
            label: "Appearance",
            icon: Palette,
            meta: `${cap(theme)} · ${cap(accent)}`,
          },
          {
            id: "companion",
            label: "Companion",
            icon: Cable,
            meta:
              bridge.status?.running && bridge.status.enabled
                ? `Active · 127.0.0.1:${bridge.status.port ?? "?"}`
                : bridge.loading
                  ? "Loading..."
                  : "Offline",
          },
        ],
      },
    ],
    [settings, projects.length, theme, accent, bridge.status, bridge.loading]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
        return;
      }
      if (e.key === "Escape" && isDirty) {
        const t = e.target as HTMLElement | null;
        if (t && ["INPUT", "SELECT", "TEXTAREA"].includes(t.tagName)) return;
        e.preventDefault();
        reset();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save, reset, isDirty]);

  const toggleAutostart = useCallback(async () => {
    const next = !autostart;
    try {
      await invoke("set_autostart", { enabled: next });
      setAutostart(next);
    } catch (e) {
      notify(`Autostart change failed: ${e}`, "error");
    }
  }, [autostart, setAutostart, notify]);

  return (
    <div className="flex flex-col gap-lg pb-24">
      <div className="flex items-center justify-between pb-md border-b border-outline-variant/30">
        <div>
          <h2 className="font-headline-md text-headline-md text-on-surface font-bold tracking-tight">Settings</h2>
          <p className="font-body-sm text-on-surface-variant">
            Configure how DevDock discovers, runs, and manages projects.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-xl items-start">
        <SettingsTabs groups={navGroups} active={activeTab} onChange={setActiveTab} />

        <div className="md:col-start-2 flex flex-col gap-xl min-w-0">
          {!settings ? (
            <div className="flex items-center gap-2 text-on-surface-variant font-body-sm">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading settings...
            </div>
          ) : (
            <>
              {activeTab === "scanning" && <ScanningSection settings={settings} update={update} />}
              {activeTab === "ports" && <PortMappingsSection settings={settings} update={update} />}
              {activeTab === "autostart" && <AutoStartSection settings={settings} update={update} />}
              {activeTab === "sequences" && (
                <SequencesSection
                  settings={settings}
                  saved={persisted?.sequences ?? {}}
                  update={update}
                  onError={(text) => notify(text, "error")}
                />
              )}
              {activeTab === "appearance" && (
                <AppearanceSection
                  shortcut={settings.global_shortcut ?? ""}
                  onShortcutChange={(global_shortcut) => update({ global_shortcut })}
                  autostart={autostart}
                  onToggleAutostart={toggleAutostart}
                  onError={(text) => notify(text, "error")}
                />
              )}
              {activeTab === "companion" && (
                <CompanionSection bridge={bridge} onError={(text) => notify(text, "error")} />
              )}
            </>
          )}
        </div>
      </div>

      <SettingsFooter saving={saving} isDirty={isDirty} message={message} onSave={save} onReset={reset} />
    </div>
  );
}
import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { AppSettings } from "../types";

export type SettingsMessage = { type: "error" | "success" | "info"; text: string } | null;

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((v, i) => deepEqual(v, b[i]));
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ka = Object.keys(a as Record<string, unknown>);
    const kb = Object.keys(b as Record<string, unknown>);
    if (ka.length !== kb.length) return false;
    return ka.every((k) => deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
  }
  return false;
}

export type SettingsUpdater =
  | Partial<AppSettings>
  | ((current: AppSettings) => AppSettings);

export type SettingsUpdateFn = (updater: SettingsUpdater) => void;

export function useSettingsEditor() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [persisted, setPersisted] = useState<AppSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<SettingsMessage>(null);
  const [autostart, setAutostart] = useState(false);

  const reload = useCallback(async () => {
    try {
      const loaded = await invoke<AppSettings>("get_settings");
      setSettings(loaded);
      setPersisted(loaded);
    } catch (e) {
      console.error("Failed to load settings:", e);
    }
    try {
      setAutostart(await invoke<boolean>("is_autostart_enabled"));
    } catch {
      setAutostart(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const update = useCallback((updater: SettingsUpdater) => {
    setSettings((prev) => {
      if (!prev) return prev;
      return typeof updater === "function" ? updater(prev) : { ...prev, ...updater };
    });
    setMessage(null);
  }, []);

  const isDirty = settings !== null && persisted !== null && !deepEqual(settings, persisted);

  const save = useCallback(async () => {
    if (!settings || !persisted) return;
    setSaving(true);
    setMessage(null);
    try {
      // Theme, notes and overrides are saved elsewhere while this page is open,
      // so apply only the fields edited here on top of the latest settings.
      const latest = await invoke<AppSettings>("get_settings");
      const edited = Object.fromEntries(
        Object.entries(settings).filter(([k, v]) => !deepEqual(v, persisted[k as keyof AppSettings]))
      );
      const next: AppSettings = { ...latest, ...edited };
      await invoke("save_settings", { settings: next });
      setSettings(next);
      setPersisted(next);
      setMessage({ type: "success", text: "All changes saved." });
    } catch (e) {
      setMessage({ type: "error", text: `Couldn't save settings: ${e}` });
    }
    setSaving(false);
  }, [settings, persisted]);

  const reset = useCallback(() => {
    if (!persisted) return;
    setSettings(persisted);
    setMessage({ type: "info", text: "Changes discarded." });
  }, [persisted]);

  const notify = useCallback((text: string, type: "error" | "success" | "info" = "error") => {
    setMessage({ type, text });
  }, []);

  return {
    settings,
    persisted,
    isDirty,
    saving,
    message,
    autostart,
    setAutostart,
    reload,
    update,
    save,
    reset,
    notify,
  };
}
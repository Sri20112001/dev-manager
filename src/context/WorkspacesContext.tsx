import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import type { AppSettings } from "../types";

interface WorkspacesState {
  workspaces: Record<string, string[]>;
  load: () => Promise<void>;
  /** Create a workspace, or replace `previousName`. */
  save: (name: string, ids: string[], previousName?: string) => Promise<void>;
  remove: (name: string) => Promise<void>;
}

async function write(change: (current: Record<string, string[]>) => void) {
  const settings = await invoke<AppSettings>("get_settings");
  const workspaces = { ...(settings.workspaces ?? {}) };
  change(workspaces);
  await invoke("save_settings", { settings: { ...settings, workspaces } });
  return workspaces;
}

export const useWorkspaces = create<WorkspacesState>((set) => ({
  workspaces: {},

  load: async () => {
    try {
      const settings = await invoke<AppSettings>("get_settings");
      set({ workspaces: settings.workspaces ?? {} });
    } catch (e) {
      console.error("Failed to load workspaces:", e);
    }
  },

  save: async (name, ids, previousName) => {
    const workspaces = await write((all) => {
      if (previousName) delete all[previousName];
      all[name] = ids;
    });
    set({ workspaces });
  },

  remove: async (name) => {
    const workspaces = await write((all) => {
      delete all[name];
    });
    set({ workspaces });
  },
}));

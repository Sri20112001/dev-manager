import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import type { Project, HealthStatus, ResourceStats } from "../types";

interface ProjectsState {
  projects: Project[];
  loading: boolean;
  health: Record<string, HealthStatus>;
  resourceStats: ResourceStats | null;
  loadProjects: () => Promise<void>;
  startProject: (name: string) => Promise<boolean>;
  stopProject: (name: string) => Promise<boolean>;
  restartProject: (name: string) => Promise<boolean>;
  installDeps: (name: string) => Promise<boolean>;
  startAll: () => Promise<boolean>;
  stopAll: () => Promise<boolean>;
}

export const useProjectsStore = create<ProjectsState>((set) => ({
  projects: [],
  loading: true,
  health: {},
  resourceStats: null,

  loadProjects: async () => {
    try {
      const result = await invoke<Project[]>("scan_projects");
      set({ projects: result });
    } catch (e) {
      console.error("Failed to scan projects:", e);
    } finally {
      set({ loading: false });
    }
  },

  startProject: async (name: string) => {
    try {
      await invoke("start_project", { name });
      set((s) => ({ health: { ...s.health, [name]: "starting" } }));
      return true;
    } catch (e) {
      console.error("Failed to start project:", e);
      return false;
    }
  },

  stopProject: async (name: string) => {
    try {
      await invoke("stop_project", { name });
      set((s) => ({ health: { ...s.health, [name]: "stopped" } }));
      return true;
    } catch (e) {
      console.error("Failed to stop project:", e);
      return false;
    }
  },

  restartProject: async (name: string) => {
    try {
      await invoke("restart_project", { name });
      set((s) => ({ health: { ...s.health, [name]: "starting" } }));
      return true;
    } catch (e) {
      console.error("Failed to restart project:", e);
      return false;
    }
  },

  installDeps: async (name: string) => {
    try {
      await invoke("install_deps", { name });
      return true;
    } catch (e) {
      console.error("Failed to install deps:", e);
      return false;
    }
  },

  startAll: async () => {
    try {
      await invoke("start_all");
      return true;
    } catch (e) {
      console.error("Failed to start all:", e);
      return false;
    }
  },

  stopAll: async () => {
    try {
      await invoke("stop_all");
      set({ health: {} });
      return true;
    } catch (e) {
      console.error("Failed to stop all:", e);
      return false;
    }
  },
}));

export function useProjects() {
  return useProjectsStore();
}

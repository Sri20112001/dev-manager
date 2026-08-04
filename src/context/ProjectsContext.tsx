import { useState, useEffect, useCallback, createContext, useContext, ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { Project, HealthStatus, ResourceStats } from "../types";

interface ProjectsContextValue {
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

const ProjectsContext = createContext<ProjectsContextValue | null>(null);

export function ProjectsProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [health, setHealth] = useState<Record<string, HealthStatus>>({});
  const [resourceStats, setResourceStats] = useState<ResourceStats | null>(null);

  const loadProjects = useCallback(async () => {
    try {
      const result = await invoke<Project[]>("scan_projects");
      setProjects(result);
    } catch (e) {
      console.error("Failed to scan projects:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
    const unlistenStarted = listen("process-started", loadProjects);
    const unlistenExited = listen("process-exited", loadProjects);
    const unlistenSettings = listen("settings-changed", loadProjects);
    return () => {
      unlistenStarted.then((fn) => fn());
      unlistenExited.then((fn) => fn());
      unlistenSettings.then((fn) => fn());
    };
  }, [loadProjects]);

  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const stats = await invoke<ResourceStats>("get_resource_stats");
        if (!cancelled) setResourceStats(stats);
      } catch (e) {
        console.error("Failed to load resource stats:", e);
      }
    };
    poll();
    const interval = setInterval(poll, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  const runningNames = projects.filter((p) => p.status === "running").map((p) => p.name);

  useEffect(() => {
    if (runningNames.length === 0) {
      setHealth({});
      return;
    }
    const check = async () => {
      const next: Record<string, HealthStatus> = {};
      await Promise.all(
        runningNames.map(async (name) => {
          try {
            const status = await invoke<string>("check_health", { name });
            next[name] = status as HealthStatus;
          } catch {
            next[name] = "starting";
          }
        })
      );
      setHealth(next);
    };
    check();
    const interval = setInterval(check, 3000);
    return () => clearInterval(interval);
  }, [runningNames.join("|")]);

  const startProject = useCallback(async (name: string) => {
    try {
      await invoke("start_project", { name });
      setHealth((h) => ({ ...h, [name]: "starting" }));
      return true;
    } catch (e) {
      console.error("Failed to start project:", e);
      return false;
    }
  }, []);

  const stopProject = useCallback(async (name: string) => {
    try {
      await invoke("stop_project", { name });
      setHealth((h) => ({ ...h, [name]: "stopped" }));
      return true;
    } catch (e) {
      console.error("Failed to stop project:", e);
      return false;
    }
  }, []);

  const restartProject = useCallback(async (name: string) => {
    try {
      await invoke("restart_project", { name });
      setHealth((h) => ({ ...h, [name]: "starting" }));
      return true;
    } catch (e) {
      console.error("Failed to restart project:", e);
      return false;
    }
  }, []);

  const installDeps = useCallback(async (name: string) => {
    try {
      await invoke("install_deps", { name });
      return true;
    } catch (e) {
      console.error("Failed to install deps:", e);
      return false;
    }
  }, []);

  const startAll = useCallback(async () => {
    try {
      await invoke("start_all");
      return true;
    } catch (e) {
      console.error("Failed to start all:", e);
      return false;
    }
  }, []);

  const stopAll = useCallback(async () => {
    try {
      await invoke("stop_all");
      setHealth({});
      return true;
    } catch (e) {
      console.error("Failed to stop all:", e);
      return false;
    }
  }, []);

  return (
    <ProjectsContext.Provider
      value={{
        projects,
        loading,
        health,
        resourceStats,
        loadProjects,
        startProject,
        stopProject,
        restartProject,
        installDeps,
        startAll,
        stopAll,
      }}
    >
      {children}
    </ProjectsContext.Provider>
  );
}

export function useProjects() {
  const ctx = useContext(ProjectsContext);
  if (!ctx) throw new Error("useProjects must be used within ProjectsProvider");
  return ctx;
}

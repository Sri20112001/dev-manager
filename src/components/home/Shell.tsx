import TitleBar from "../ui/TitleBar";
import Sidebar from "../ui/Sidebar";
import { useWorkspaces } from "../../context/WorkspacesContext";

import Project from "../../pages/Project";
import ProjectDetail from "../../pages/ProjectDetail";
import Logs from "../../pages/Logs";
import Settings from "../../pages/Settings";
import Home from "../../pages/Home";
import { useProjects, useProjectsStore } from "../../context/ProjectsContext";
import { useTheme, useThemeStore } from "../../context/ThemeContext";
import { useWindowState } from "../../hooks/useWindowState";
import { useToast } from "../ui/Toast";
import ConfirmDialog from "../ui/ConfirmDialog";
import SplashScreen from "../ui/SplashScreen";
import { Route, Routes, useNavigate } from "react-router-dom";
import { type CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { HealthStatus, ResourceStats, TaskFinished } from "../../types";

const Shell = () => {
  const { projects, loading, loadProjects } = useProjects();
  const { toggleTheme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const resourceStats = useProjectsStore((s) => s.resourceStats);
  const [closeCount, setCloseCount] = useState(0);
  const [minSplashDone, setMinSplashDone] = useState(false);

  useWindowState();

  const alertThrottle = useRef<Record<string, number>>({});

  const checkForAlerts = useCallback(
    (stats: ResourceStats) => {
      const projects = useProjectsStore.getState().projects;
      const names = new Map(projects.map((p) => [p.id, p.name]));
      const now = Date.now();
      for (const [id, stat] of Object.entries(stats.processes)) {
        if (!names.has(id)) continue;
        const highCpu = stat.cpu > 90;
        const highMem = stats.total_memory > 0 && stat.memory > stats.total_memory * 0.3;
        if (!highCpu && !highMem) continue;
        const last = alertThrottle.current[id] ?? 0;
        if (now - last < 60000) continue;
        alertThrottle.current[id] = now;
        const parts: string[] = [];
        if (highCpu) parts.push(`CPU ${stat.cpu.toFixed(0)}%`);
        if (highMem) parts.push(`mem ${(stat.memory / 1024 / 1024).toFixed(0)}MB`);
        toast("info", `${names.get(id)} is using high resources (${parts.join(", ")})`);
      }
    },
    [toast]
  );

  useEffect(() => {
    const t = setTimeout(() => setMinSplashDone(true), 900);
    return () => clearTimeout(t);
  }, []);

  const running = projects.filter((p) => p.kind === "service" && p.status === "running");
  const serviceCount = projects.filter((p) => p.kind === "service").length;
  const runningKey = running.map((p) => p.id).join("|");

  useEffect(() => {
    useThemeStore.getState().initTheme();
    useWorkspaces.getState().load();
    loadProjects();

    let active = true;
    const unlistenStarted = listen("process-started", loadProjects);
    const unlistenExited = listen("process-exited", (event) => {
      const payload = event.payload as {
        project_name?: string;
        exit_code?: number;
        requested?: boolean;
      };
      const code = payload.exit_code;
      if (!payload.requested && code != null && code !== 0) {
        toast(
          "error",
          `${payload.project_name ?? "A project"} crashed with exit code ${code}`
        );
      }
      loadProjects();
    });
    const unlistenSettings = listen("settings-changed", () => {
      loadProjects();
      useWorkspaces.getState().load();
    });
    const unlistenTask = listen<TaskFinished>("task-finished", ({ payload }) => {
      const ok = payload.exit_code === 0;
      const what =
        payload.task === "install"
          ? ok ? "Dependencies installed" : `Install failed with exit code ${payload.exit_code}`
          : ok ? `${payload.label} finished` : `${payload.label} failed with exit code ${payload.exit_code}`;
      toast(ok ? "success" : "error", `${payload.project_name}: ${what}`);
    });
    const unlistenClose = listen<number>("close-requested", ({ payload }) => setCloseCount(payload));

    invoke<string | null>("take_settings_warning")
      .then((warning) => warning && toast("error", warning, 20000))
      .catch(() => undefined);

    const pollStats = async () => {
      try {
        const stats = await invoke<ResourceStats>("get_resource_stats");
        if (active) {
          useProjectsStore.setState({ resourceStats: stats });
          checkForAlerts(stats);
        }
      } catch (e) {
        console.error("Failed to load resource stats:", e);
      }
    };
    pollStats();
    const interval = setInterval(pollStats, 3000);

    return () => {
      active = false;
      clearInterval(interval);
      unlistenStarted.then((fn) => fn());
      unlistenExited.then((fn) => fn());
      unlistenSettings.then((fn) => fn());
      unlistenTask.then((fn) => fn());
      unlistenClose.then((fn) => fn());
    };
  }, [loadProjects, toast, checkForAlerts]);

  useEffect(() => {
    if (!runningKey) {
      useProjectsStore.setState({ health: {} });
      return;
    }
    const ids = runningKey.split("|");
    const check = async () => {
      const next: Record<string, HealthStatus> = {};
      await Promise.all(
        ids.map(async (id) => {
          try {
            next[id] = (await invoke<string>("check_health", { id })) as HealthStatus;
          } catch {
            next[id] = "starting";
          }
        })
      );
      useProjectsStore.setState({ health: next });
    };
    check();
    const interval = setInterval(check, 3000);
    return () => clearInterval(interval);
  }, [runningKey]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey && e.shiftKey)) return;
      const key = e.key.toLowerCase();
      if (key === "r") {
        e.preventDefault();
        loadProjects();
      } else if (key === "1") {
        e.preventDefault();
        navigate("/");
      } else if (key === "2") {
        e.preventDefault();
        navigate("/logs");
      } else if (key === "3") {
        e.preventDefault();
        navigate("/settings");
      } else if (key === "t") {
        e.preventDefault();
        toggleTheme();
      } else if (key === "b") {
        e.preventDefault();
        setSidebarCollapsed((collapsed) => !collapsed);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [loadProjects, navigate, toggleTheme]);

  if (loading || !minSplashDone) {
    return <SplashScreen />;
  }

  return (
    <div
      className="h-screen flex flex-col overflow-hidden bg-background text-on-background pt-9"
      style={{ "--sidebar-width": sidebarCollapsed ? "3.5rem" : "12rem" } as CSSProperties}
    >
      <TitleBar />
      <Sidebar collapsed={sidebarCollapsed} />
      <div className="ml-[var(--sidebar-width)] flex-1 flex flex-col min-w-0 min-h-0">
        <main className="flex-1 flex flex-col gap-3 min-w-0 min-h-0 overflow-auto px-3 py-2">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/project" element={<Project />} />
            <Route path="/project/:id" element={<ProjectDetail />} />
            <Route path="/logs" element={<Logs />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        </main>
        <footer className="mx-3 flex shrink-0 flex-wrap justify-between gap-2 border-t border-outline-variant py-2 text-[11.5px] text-on-surface-variant">
          <span>
            {serviceCount} projects, {running.length} running
          </span>
          {resourceStats && resourceStats.total_memory > 0 && (
            <span>
              CPU {resourceStats.system_cpu.toFixed(0)}%, memory {(resourceStats.used_memory / 1024 ** 3).toFixed(1)} of{" "}
              {(resourceStats.total_memory / 1024 ** 3).toFixed(1)} GB
            </span>
          )}
        </footer>
      </div>
      <ConfirmDialog
        open={closeCount > 0}
        title="Quit DevDock?"
        message={`Quitting stops ${closeCount === 1 ? "the running server" : `all ${closeCount} running servers`}. You can keep DevDock in the tray instead.`}
        confirmLabel="Stop and Quit"
        onConfirm={() => invoke("quit_app")}
        secondaryLabel="Keep in Tray"
        onSecondary={() => {
          setCloseCount(0);
          getCurrentWindow().hide();
        }}
        onCancel={() => setCloseCount(0)}
      />
    </div>
  );
};

export default Shell;

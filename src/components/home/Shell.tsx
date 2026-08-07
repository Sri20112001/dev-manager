import TitleBar from "../ui/TitleBar";
import Sidebar from "../ui/Sidebar";

import Dashboard from "../../pages/Dashboard";
import ProjectDetail from "../../pages/ProjectDetail";
import Logs from "../../pages/Logs";
import Settings from "../../pages/Settings";
import Home from "../../pages/Home";
import { useProjects, useProjectsStore } from "../../context/ProjectsContext";
import { useTheme, useThemeStore } from "../../context/ThemeContext";
import SplashScreen from "../ui/SplashScreen";
import { Route, Routes, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { HealthStatus, ResourceStats } from "../../types";

const Shell = () => {
  const { projects, loading, loadProjects } = useProjects();
  const { toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [minSplashDone, setMinSplashDone] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setMinSplashDone(true), 900);
    return () => clearTimeout(t);
  }, []);

  const running = projects.filter((p) => p.status === "running");
  const runningKey = running.map((p) => p.name).join("|");
  const margin = sidebarOpen ? "ml-60" : "ml-16";

  useEffect(() => {
    useThemeStore.getState().initTheme();
    loadProjects();

    let active = true;
    const unlistenStarted = listen("process-started", loadProjects);
    const unlistenExited = listen("process-exited", loadProjects);
    const unlistenSettings = listen("settings-changed", loadProjects);

    const pollStats = async () => {
      try {
        const stats = await invoke<ResourceStats>("get_resource_stats");
        if (active) useProjectsStore.setState({ resourceStats: stats });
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
    };
  }, [loadProjects]);

  useEffect(() => {
    if (!runningKey) {
      useProjectsStore.setState({ health: {} });
      return;
    }
    const names = runningKey.split("|");
    const check = async () => {
      const next: Record<string, HealthStatus> = {};
      await Promise.all(
        names.map(async (name) => {
          try {
            next[name] = (await invoke<string>("check_health", { name })) as HealthStatus;
          } catch {
            next[name] = "starting";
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
        setSidebarOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [loadProjects, navigate, toggleTheme]);

  if (loading || !minSplashDone) {
    return <SplashScreen />;
  }

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-background text-on-background">
      <TitleBar />
      <Sidebar
        runningCount={running.length}
        running={running}
        open={sidebarOpen}
        onToggle={() => setSidebarOpen(sidebarOpen)}
        onRefresh={loadProjects}
      />
      <main
        className={`${margin} flex-1 flex flex-col gap-lg min-w-0 min-h-0 overflow-auto px-4 sm:px-6 lg:px-10 xl:px-12 py-6 lg:py-12 transition-all duration-200`}
      >
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/project" element={<Dashboard />} />
          <Route path="/project/:name" element={<ProjectDetail />} />
          <Route path="/logs" element={<Logs />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </main>
    </div>
  );
};

export default Shell;

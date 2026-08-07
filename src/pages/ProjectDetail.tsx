import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { listen, UnlistenFn } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import type { Project, LogEntry, AppSettings, ProjectOverride } from "../types";
import { useProjects } from "../context/ProjectsContext";
import { useToast } from "../components/ui/Toast";
import ProjectDetailHeader from "../components/project-detail/ProjectDetailHeader";
import DeploymentInfo from "../components/project-detail/DeploymentInfo";
import OverridesEditor from "../components/project-detail/OverridesEditor";
import LogConsole from "../components/project-detail/LogConsole";
import ResourceChart from "../components/project-detail/ResourceChart";
import { useProcessMetrics } from "../hooks/useProcessMetrics";
import { formatCpu, formatMemory } from "../utils/format";
import { Loader2 } from "../components/ui/icons";

export default function ProjectDetail() {
  const { name } = useParams<{ name: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { resourceStats } = useProjects();
  const [project, setProject] = useState<Project | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [follow, setFollow] = useState(true);
  const [autoStart, setAutoStart] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [override, setOverride] = useState<ProjectOverride>({});
  const [overrideDirty, setOverrideDirty] = useState(false);

  const syncProjectState = async () => {
    if (!name) return;
    try {
      const projects = await invoke<Project[]>("scan_projects");
      const currentProject = projects.find((x) => x.name === name);
      if (currentProject) setProject(currentProject);
    } catch (err) {
      console.error("Failed to sync project status", err);
    }
  };

  const loadLogs = async () => {
    if (!name) return;
    try {
      const entries = await invoke<LogEntry[]>("get_project_logs", { name });
      setLogs(entries);
    } catch (err) {
      console.error("Failed to load logs", err);
    }
  };

  const loadAutoStart = async () => {
    if (!name) return;
    try {
      const settings = await invoke<AppSettings>("get_settings");
      setAutoStart(settings.auto_start.includes(name));
      setOverride(settings.overrides[name] ?? {});
    } catch (err) {
      console.error("Failed to load settings", err);
    }
  };

  useEffect(() => {
    syncProjectState();
    loadLogs();
    loadAutoStart();
  }, [name]);

  useEffect(() => {
    if (!name) return;
    const unlistenInstall = listen("install-finished", () => {
      setInstalling(false);
      toast("success", `Dependencies installed for ${name}`);
    });
    return () => {
      unlistenInstall.then((fn) => fn());
    };
  }, [name, toast]);

  useEffect(() => {
    if (!name) return;

    const unlisteners: UnlistenFn[] = [];
    let cancelled = false;

    const setupListeners = async () => {
      const unlistenLog = await listen<LogEntry>("process-log", (event) => {
        if (event.payload.project === name) {
          setLogs((prev) => [...prev.slice(-499), event.payload]);
        }
      });
      const unlistenExit = await listen("process-exited", syncProjectState);
      const unlistenStart = await listen("process-started", syncProjectState);

      if (cancelled) {
        unlistenLog();
        unlistenExit();
        unlistenStart();
        return;
      }
      unlisteners.push(unlistenLog, unlistenExit, unlistenStart);
    };

    setupListeners();

    return () => {
      cancelled = true;
      unlisteners.forEach((unlisten) => unlisten());
    };
  }, [name]);

  const metrics = useProcessMetrics(name);

  if (!project) {
    return (
      <div className="flex items-center justify-center flex-1">
        <div className="text-on-surface-variant font-body-sm animate-pulse flex items-center gap-2">
          <Loader2 className="animate-spin w-4 h-4" />
          Loading project data...
        </div>
      </div>
    );
  }

  const isRunning = project.status === "running";

  const handleStart = async () => {
    try {
      await invoke("start_project", { name });
      toast("success", `${project.name} started`);
    } catch (err) {
      toast("error", `Failed to start ${project.name}: ${err}`);
    }
    await syncProjectState();
  };

  const handleStop = async () => {
    try {
      await invoke("stop_project", { name });
      toast("info", `${project.name} stopped`);
    } catch (err) {
      toast("error", `Failed to stop ${project.name}: ${err}`);
    }
    await syncProjectState();
  };

  const handleRestart = async () => {
    try {
      await invoke("restart_project", { name });
      toast("info", `Restarting ${project.name}...`);
    } catch (err) {
      toast("error", `Failed to restart ${project.name}: ${err}`);
    }
    await syncProjectState();
  };

  const handleInstallDeps = async () => {
    setInstalling(true);
    try {
      await invoke("install_deps", { name });
      toast("info", `Installing dependencies for ${project.name}...`);
    } catch (err) {
      setInstalling(false);
      toast("error", `Failed to install deps: ${err}`);
    }
  };

  const saveOverride = async () => {
    try {
      const settings = await invoke<AppSettings>("get_settings");
      const overrides = { ...settings.overrides };
      const cleaned: ProjectOverride = {};
      if (override.dev_script && override.dev_script.trim()) cleaned.dev_script = override.dev_script.trim();
      if (override.port) cleaned.port = Number(override.port);
      if (override.env) {
        const filteredEnv = Object.fromEntries(
          Object.entries(override.env).filter(([k]) => k && k.trim() !== "")
        );
        if (Object.keys(filteredEnv).length > 0) cleaned.env = filteredEnv;
      }
      if (Object.keys(cleaned).length === 0) delete overrides[name!];
      else overrides[name!] = cleaned;
      await invoke("save_settings", { settings: { ...settings, overrides } });
      setOverrideDirty(false);
      toast("success", "Overrides saved");
    } catch (err) {
      toast("error", `Failed to save overrides: ${err}`);
    }
  };

  const handleOverrideChange = (next: ProjectOverride) => {
    setOverride(next);
    setOverrideDirty(true);
  };

  const openExplorer = async () => {
    try {
      await invoke("open_in_explorer", { path: project.path });
    } catch (err) {
      console.error(err);
    }
  };

  const openVSCode = async () => {
    try {
      await invoke("open_in_vscode", { path: project.path });
    } catch (err) {
      toast("error", "VS Code CLI not found on PATH");
    }
  };

  const launchLocal = () => {
    if (!project.port) return;
    invoke("open_url", { url: `http://localhost:${project.port}` })
      .catch((err) => toast("error", `Failed to open in browser: ${err}`));
  };

  const toggleAutoStart = async () => {
    try {
      const settings = await invoke<AppSettings>("get_settings");
      const has = settings.auto_start.includes(project.name);
      const auto_start = has
        ? settings.auto_start.filter((n) => n !== project.name)
        : [...settings.auto_start, project.name];
      await invoke("save_settings", { settings: { ...settings, auto_start } });
      setAutoStart(!has);
      toast(has ? "info" : "success", has ? "Removed from auto-start" : "Will start on launch");
    } catch (err) {
      toast("error", "Failed to update auto-start");
    }
  };

  const processStat = resourceStats?.processes[project.name];
  const cpuLabel = processStat
    ? `${formatCpu(processStat.cpu)} · ${formatMemory(processStat.memory)}`
    : null;

  const gpu = resourceStats?.gpu;
  const gpuProcess = gpu?.available
    ? gpu.processes.find(
        (p) => p.pid === project.pid || (project.runtime === "python" && p.name.toLowerCase().includes("python"))
      )
    : undefined;
  const gpuBytes = isRunning && gpuProcess ? gpuProcess.used_memory_bytes : null;
  const gpuUtil = isRunning && gpuProcess ? gpuProcess.utilization : null;
  const gpuLabel = gpuBytes != null ? formatMemory(gpuBytes) : null;

  return (
    <div className="flex flex-col gap-4 h-full min-h-0">
      <ProjectDetailHeader
        project={project}
        isRunning={isRunning}
        installing={installing}
        autoStart={autoStart}
        onBack={() => navigate(-1)}
        onStart={handleStart}
        onStop={handleStop}
        onRestart={handleRestart}
        onInstallDeps={handleInstallDeps}
        onToggleAutoStart={toggleAutoStart}
        onLaunch={launchLocal}
      />

      <div className="flex flex-col gap-4 flex-1 min-h-0">
        <ResourceChart series={metrics} />

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-stretch">
          <DeploymentInfo
            project={project}
            isRunning={isRunning}
            cpu={cpuLabel}
            gpu={gpuLabel}
            gpuUtil={gpuUtil}
            onOpenExplorer={openExplorer}
            onOpenVSCode={openVSCode}
          />

          <OverridesEditor
            override={override}
            defaultScript={project.dev_script}
            availableScripts={project.available_scripts ?? []}
            defaultPort={project.port}
            dirty={overrideDirty}
            onOverrideChange={handleOverrideChange}
            onSave={saveOverride}
          />
        </div>

        <LogConsole
          logs={logs}
          isRunning={isRunning}
          follow={follow}
          onToggleFollow={() => setFollow((f) => !f)}
          onClear={() => setLogs([])}
        />
      </div>
    </div>
  );
}
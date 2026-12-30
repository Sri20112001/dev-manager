import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { listen, UnlistenFn } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import type { Project, LogEntry, AppSettings, ProjectOverride, TaskFinished } from "../types";
import { useToast } from "../components/ui/Toast";
import ProjectDetailHeader from "../components/project-detail/ProjectDetailHeader";
import DeploymentInfo from "../components/project-detail/DeploymentInfo";
import OverridesEditor from "../components/project-detail/OverridesEditor";
import LogConsole from "../components/project-detail/LogConsole";
import ResourceChart from "../components/project-detail/ResourceChart";
import UptimeHistory from "../components/project-detail/UptimeHistory";
import WebPreview from "../components/project-detail/WebPreview";
import WorkspaceDetail from "../components/project-detail/WorkspaceDetail";
import NotesAndQuickCommands from "../components/project-detail/NotesAndQuickCommands";
import { useProcessMetrics } from "../hooks/useProcessMetrics";
import { useLiveUptime } from "../hooks/useLiveUptime";
import { useProjectsStore } from "../context/ProjectsContext";
import { formatMemory } from "../utils/format";
import { useProjectSessions } from "../hooks/useProjectSessions";
import Button from "../components/ui/Button";
import { FolderX, Loader2 } from "../components/ui/icons";

export default function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [project, setProject] = useState<Project | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [follow, setFollow] = useState(true);
  const [autoStart, setAutoStart] = useState(false);
  const [notify, setNotify] = useState(true);
  const [installing, setInstalling] = useState(false);
  const [override, setOverride] = useState<ProjectOverride>({});
  const [overrideDirty, setOverrideDirty] = useState(false);

  const syncProjectState = async () => {
    if (!id) return;
    try {
      const projects = await invoke<Project[]>("scan_projects");
      const currentProject = projects.find((x) => x.id === id);
      if (currentProject) setProject(currentProject);
      setNotFound(!currentProject);
    } catch (err) {
      console.error("Failed to sync project status", err);
    }
  };

  const clearLogs = async () => {
    try {
      await invoke("clear_logs", { ids: [id] });
      setLogs([]);
    } catch (err) {
      toast("error", `Failed to clear logs: ${err}`);
    }
  };

  const loadLogs = async () => {
    if (!id) return;
    try {
      const entries = await invoke<LogEntry[]>("get_project_logs", { id });
      setLogs(entries);
    } catch (err) {
      console.error("Failed to load logs", err);
    }
  };

  const loadAutoStart = async () => {
    if (!id) return;
    try {
      const settings = await invoke<AppSettings>("get_settings");
      setAutoStart(settings.auto_start.includes(id));
      setNotify(!(settings.muted_notifications ?? []).includes(id));
      setOverride(settings.overrides[id] ?? {});
    } catch (err) {
      console.error("Failed to load settings", err);
    }
  };

  useEffect(() => {
    setProject(null);
    setNotFound(false);
    syncProjectState();
    loadLogs();
    loadAutoStart();
  }, [id]);

  useEffect(() => {
    if (!id) return;
    const unlistenInstall = listen<TaskFinished>("task-finished", ({ payload }) => {
      if (payload.project_id === id && payload.task === "install") setInstalling(false);
    });
    return () => {
      unlistenInstall.then((fn) => fn());
    };
  }, [id]);

  useEffect(() => {
    if (!id) return;

    const unlisteners: UnlistenFn[] = [];
    let cancelled = false;

    const setupListeners = async () => {
      const unlistenLog = await listen<LogEntry>("process-log", (event) => {
        if (event.payload.project_id === id) {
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
  }, [id]);

  const metrics = useProcessMetrics(id);
  const sessions = useProjectSessions(id);
  const uptime = useLiveUptime(project);
  const usage = useProjectsStore((s) => (id ? s.resourceStats?.processes[id] : undefined));

  if (notFound) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        <FolderX className="w-8 h-8 text-on-surface-variant" />
        <h1 className="font-headline-md text-headline-md text-on-surface">Project not found</h1>
        <p className="font-body-sm text-body-sm text-on-surface-variant max-w-sm">
          It may have been moved, deleted, or left out of the scanned folders.
        </p>
        <Button variant="primary" onClick={() => navigate("/project")}>
          Back to Projects
        </Button>
      </div>
    );
  }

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

  if (project.kind === "workspace") {
    return <WorkspaceDetail project={project} />;
  }

  const isRunning = project.status === "running";

  const handleStart = async () => {
    try {
      await invoke("start_project", { id });
      toast("success", `${project.name} started`);
    } catch (err) {
      toast("error", `Failed to start ${project.name}: ${err}`);
    }
    await syncProjectState();
  };

  const handleStop = async () => {
    try {
      await invoke("stop_project", { id });
      toast("info", `${project.name} stopped`);
    } catch (err) {
      toast("error", `Failed to stop ${project.name}: ${err}`);
    }
    await syncProjectState();
  };

  const handleRestart = async () => {
    try {
      await invoke("restart_project", { id });
      toast("info", `Restarting ${project.name}...`);
    } catch (err) {
      toast("error", `Failed to restart ${project.name}: ${err}`);
    }
    await syncProjectState();
  };

  const handleInstallDeps = async () => {
    setInstalling(true);
    try {
      await invoke("install_deps", { id });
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
      if (override.entry_file && override.entry_file.trim()) {
        cleaned.entry_file = override.entry_file.trim();
      }
      if (override.start_command && override.start_command.trim()) {
        cleaned.start_command = override.start_command.trim();
      }
      if (override.env) {
        const filteredEnv = Object.fromEntries(
          Object.entries(override.env).filter(([k]) => k && k.trim() !== "")
        );
        if (Object.keys(filteredEnv).length > 0) cleaned.env = filteredEnv;
      }
      if (Object.keys(cleaned).length === 0) delete overrides[id!];
      else overrides[id!] = cleaned;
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
      const has = settings.auto_start.includes(project.id);
      const auto_start = has
        ? settings.auto_start.filter((n) => n !== project.id)
        : [...settings.auto_start, project.id];
      await invoke("save_settings", { settings: { ...settings, auto_start } });
      setAutoStart(!has);
      toast(has ? "info" : "success", has ? "Removed from auto-start" : "Will start on launch");
    } catch (err) {
      toast("error", "Failed to update auto-start");
    }
  };

  const toggleNotify = async () => {
    try {
      const settings = await invoke<AppSettings>("get_settings");
      const muted = settings.muted_notifications ?? [];
      const next = notify
        ? [...muted.filter((n) => n !== project.id), project.id]
        : muted.filter((n) => n !== project.id);
      await invoke("save_settings", {
        settings: { ...settings, muted_notifications: next },
      });
      setNotify(!notify);
      toast(notify ? "info" : "success", notify ? "Notifications muted" : "Notifications on");
    } catch (err) {
      toast("error", "Failed to update notifications");
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <ProjectDetailHeader
        project={project}
        isRunning={isRunning}
        uptime={uptime}
        installing={installing}
        onBack={() => navigate(-1)}
        onStart={handleStart}
        onStop={handleStop}
        onRestart={handleRestart}
        onInstallDeps={handleInstallDeps}
        onLaunch={launchLocal}
      />

      <div className="flex flex-wrap items-start gap-3">
        <div className="flex-[999_1_460px] min-w-0 h-[480px] flex flex-col [&>*]:flex-1 [&>*]:min-h-0">
          <LogConsole
            logs={logs}
            isRunning={isRunning}
            follow={follow}
            onToggleFollow={() => setFollow((f) => !f)}
            onClear={clearLogs}
          />
        </div>

        <div className="flex flex-col gap-3 flex-[1_1_260px] min-w-0">
          <section className="panel text-[13px]">
            <h2 className="text-[13.5px] font-semibold mb-2">Details</h2>
            {(
              [
                ["Port", project.port ?? "none"],
                ["Command", project.run_command || project.dev_script || "none"],
                ["CPU", usage ? `${usage.cpu.toFixed(1)}%` : "-"],
                ["Memory", usage ? formatMemory(usage.memory) : "-"],
                ["Sessions", sessions.length],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3 border-t border-outline-variant py-2">
                <span className="text-on-surface-variant">{label}</span>
                <span className="truncate" title={String(value)}>{value}</span>
              </div>
            ))}
            {(
              [
                ["Notify when it stops", notify, toggleNotify],
                ["Start with DevDock", autoStart, toggleAutoStart],
              ] as const
            ).map(([label, checked, toggle]) => (
              <label key={label} className="flex items-center justify-between gap-3 border-t border-outline-variant py-2">
                {label}
                <input type="checkbox" checked={checked} onChange={toggle} className="w-4 h-4 accent-primary" />
              </label>
            ))}
          </section>

          {isRunning && project.service_type === "web_server" && project.port && (
            <WebPreview projectId={project.id} port={project.port} name={project.name} />
          )}
        </div>
      </div>

      <ResourceChart series={metrics} />
      <UptimeHistory sessions={sessions} />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 items-stretch">
        <DeploymentInfo
          project={project}
          isRunning={isRunning}
          uptime={uptime}
          onOpenExplorer={openExplorer}
          onOpenVSCode={openVSCode}
        />
        <OverridesEditor
          override={override}
          defaultScript={project.dev_script}
          availableScripts={project.available_scripts ?? []}
          defaultPort={project.port}
          projectPath={project.path}
          runtime={project.runtime}
          dirty={overrideDirty}
          onOverrideChange={handleOverrideChange}
          onSave={saveOverride}
        />
      </div>

      <NotesAndQuickCommands projectId={project.id} projectName={project.name} />
    </div>
  );
}

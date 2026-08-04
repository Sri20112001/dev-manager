import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { listen, UnlistenFn } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import type { Project, LogEntry, AppSettings, ProjectOverride } from "../types";
import { useProjects } from "../context/ProjectsContext";
import Button from "../components/Button";
import Badge from "../components/Badge";
import { useToast } from "../components/Toast";

const FRAMEWORK_ICONS: Record<string, string> = {
  Vite: "cyclone",
  React: "code",
  "Next.js": "change_history",
  CRA: "code",
  Node: "terminal",
};

const URL_RE = /(https?:\/\/[^\s]+)/g;

function colorClass(stream: string, msg: string) {
  const lower = msg.toLowerCase();
  if (stream === "stderr") return "text-rose-400";
  if (lower.includes("error") || lower.includes("failed")) return "text-rose-400";
  if (lower.includes("warn")) return "text-amber-400";
  if (lower.includes("ready") || lower.includes("local:") || lower.includes("localhost")) {
    return "text-emerald-400";
  }
  if (lower.includes("vite") || lower.includes("npm")) return "text-sky-400";
  return "text-zinc-300";
}

function linkify(text: string, cls: string) {
  const parts = text.split(URL_RE);
  return parts.map((part, i) =>
    /^https?:\/\//.test(part) ? (
      <a key={i} href={part} target="_blank" rel="noreferrer" className="underline text-sky-400 hover:text-sky-300">
        {part}
      </a>
    ) : (
      <span key={i} className={cls}>
        {part}
      </span>
    )
  );
}

function formatUptime(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function formatCpu(cpu: number) {
  return `${cpu.toFixed(1)}%`;
}

function formatMemory(memory: number) {
  const mb = memory / (1024 * 1024);
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb.toFixed(0)} MB`;
}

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
  const bottomRef = useRef<HTMLDivElement>(null);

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
      toast("success", `npm install finished for ${name}`);
    });
    return () => {
      unlistenInstall.then((fn) => fn());
    };
  }, [name, toast]);

  useEffect(() => {
    if (!name) return;

    let activeListeners: UnlistenFn[] = [];

    const setupListeners = async () => {
      const unlistenLog = await listen<LogEntry>("process-log", (event) => {
        if (event.payload.project === name) {
          setLogs((prev) => [...prev.slice(-499), event.payload]);
        }
      });
      const unlistenExit = await listen("process-exited", syncProjectState);
      const unlistenStart = await listen("process-started", syncProjectState);

      activeListeners = [unlistenLog, unlistenExit, unlistenStart];
    };

    setupListeners();

    return () => {
      activeListeners.forEach((unlisten) => unlisten());
    };
  }, [name]);

  useEffect(() => {
    if (follow) bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs, follow]);

  if (!project) {
    return (
      <div className="flex items-center justify-center flex-1">
        <div className="text-on-surface-variant font-body-sm animate-pulse flex items-center gap-2">
          <span className="material-symbols-outlined animate-spin">progress_activity</span>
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
      if (override.env && Object.keys(override.env).length > 0) cleaned.env = { ...override.env };
      if (Object.keys(cleaned).length === 0) delete overrides[name!];
      else overrides[name!] = cleaned;
      await invoke("save_settings", { settings: { ...settings, overrides } });
      setOverrideDirty(false);
      toast("success", "Overrides saved");
    } catch (err) {
      toast("error", `Failed to save overrides: ${err}`);
    }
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

  return (
    <div className="px-4 py-6 flex flex-col gap-6">
      {/* HEADER SECTION */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-outline-variant">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate(-1)}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container-high border border-transparent hover:border-outline-variant transition-all"
            aria-label="Go Back"
          >
            <span className="material-symbols-outlined">arrow_back</span>
          </button>
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center border transition-colors duration-300 ${
                isRunning
                  ? "bg-primary-container/20 border-primary/40 text-primary"
                  : "bg-surface-container border-outline-variant text-on-surface-variant"
              }`}
            >
              <span className="material-symbols-outlined text-[28px]">
                {FRAMEWORK_ICONS[project.framework] || "code"}
              </span>
            </div>
            <div>
              <h1 className="font-headline-md text-headline-md font-bold text-on-surface tracking-tight">
                {project.name}
              </h1>
              <div className="flex items-center gap-2 mt-1">
                <Badge tone="primary">{project.framework}</Badge>
                {isRunning ? (
                  <Badge tone="success" dot>
                    {project.uptime_seconds != null
                      ? `Running · ${formatUptime(project.uptime_seconds)}`
                      : "Running"}
                  </Badge>
                ) : (
                  <Badge tone="neutral" dot>
                    Stopped
                  </Badge>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-center">
          <Button
            variant="ghost"
            icon={autoStart ? "rocket_launch" : "rocket_launch"}
            onClick={toggleAutoStart}
            className={autoStart ? "text-tertiary" : ""}
          >
            Auto-start {autoStart ? "On" : "Off"}
          </Button>
          {isRunning ? (
            <>
              <Button variant="outline" icon="refresh" onClick={handleRestart}>
                Restart
              </Button>
              <Button variant="danger" icon="stop" onClick={handleStop}>
                Stop Server
              </Button>
              <Button
                variant="primary"
                icon="open_in_new"
                onClick={() => project.port && window.open(`http://localhost:${project.port}`, "_blank")}
              >
                Launch Local
              </Button>
            </>
          ) : (
            <>
              <Button variant="secondary" icon="play_arrow" onClick={handleStart}>
                Start Development Server
              </Button>
              <Button variant="outline" icon="download" onClick={handleInstallDeps} disabled={installing}>
                {installing ? "Installing..." : "Install Deps"}
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-6 items-start">
        {/* DEPLOYMENT INFO */}
        <div className="flex flex-col gap-4 w-full">
          <div className="bg-surface-container-low border border-outline-variant rounded-2xl p-5 shadow-sm flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary-container/20 text-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]">deployed_code</span>
                </div>
                <div>
                  <h3 className="font-label-caps text-label-caps text-on-surface font-bold tracking-wider">
                    Deployment Info
                  </h3>
                  <p className="text-[11px] text-on-surface-variant font-body-sm">
                    Runtime metadata for this project
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" icon="folder_open" onClick={openExplorer}>
                  Explorer
                </Button>
                <Button variant="outline" icon="code_blocks" onClick={openVSCode}>
                  VS Code
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              <InfoTile icon="folder" label="Directory" value={project.path} isCode clickable onClick={openExplorer} />
              <InfoTile
                icon="link"
                label="Local Port"
                value={project.port ? `:${project.port}` : "Auto Assign"}
                isCode
                highlight={!!project.port}
              />
              <InfoTile icon="play_circle" label="Active Script" value={project.dev_script} isCode />
              {isRunning ? (
                <InfoTile
                  icon="timer"
                  label="Uptime"
                  value={project.uptime_seconds != null ? formatUptime(project.uptime_seconds) : "—"}
                  highlight
                />
              ) : (
                <InfoTile icon="memory" label="Process PID" value={project.pid ? project.pid.toString() : "—"} isCode />
              )}
              {isRunning && resourceStats?.processes[project.name] ? (
                <InfoTile
                  icon="speed"
                  label="CPU"
                  value={`${formatCpu(resourceStats.processes[project.name].cpu)} · ${formatMemory(resourceStats.processes[project.name].memory)}`}
                  isCode
                  highlight
                />
              ) : null}
            </div>
          </div>
        </div>

        {/* PROJECT OVERRIDES */}
        <div className="flex flex-col gap-4 w-full">
          <div className="bg-surface-container-low border border-outline-variant rounded-2xl p-5 shadow-sm flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary-container/20 text-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]">tune</span>
                </div>
                <div>
                  <h3 className="font-label-caps text-label-caps text-on-surface font-bold tracking-wider">
                    Overrides
                  </h3>
                  <p className="text-[11px] text-on-surface-variant font-body-sm">
                    Custom dev script, port, and environment variables for this project
                  </p>
                </div>
              </div>
              {overrideDirty && (
                <Button variant="primary" icon="save" onClick={saveOverride}>
                  Save Overrides
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="font-label-caps text-label-caps text-on-surface-variant font-bold uppercase tracking-wide">
                  Dev Script
                </label>
                <input
                  type="text"
                  value={override.dev_script ?? project.dev_script}
                  onChange={(e) => {
                    setOverride((o) => ({ ...o, dev_script: e.target.value }));
                    setOverrideDirty(true);
                  }}
                  placeholder="e.g. dev"
                  className="bg-surface-container-lowest border border-outline-variant rounded-lg px-md py-sm text-on-surface placeholder-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-code-sm"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="font-label-caps text-label-caps text-on-surface-variant font-bold uppercase tracking-wide">
                  Port
                </label>
                <input
                  type="number"
                  value={override.port ?? project.port ?? ""}
                  onChange={(e) => {
                    const v = e.target.value;
                    setOverride((o) => ({ ...o, port: v ? Number(v) : undefined }));
                    setOverrideDirty(true);
                  }}
                  placeholder="Auto"
                  className="bg-surface-container-lowest border border-outline-variant rounded-lg px-md py-sm text-on-surface placeholder-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-code-sm"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <label className="font-label-caps text-label-caps text-on-surface-variant font-bold uppercase tracking-wide">
                  Environment Variables
                </label>
                <button
                  onClick={() => {
                    setOverride((o) => ({ ...o, env: { ...(o.env ?? {}), "": "" } }));
                    setOverrideDirty(true);
                  }}
                  className="font-label-caps text-label-caps text-primary hover:brightness-110 transition-all"
                >
                  + Add Variable
                </button>
              </div>
              {Object.entries(override.env ?? {}).map(([k, v]) => (
                <div key={k || "__new__"} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={k}
                    placeholder="KEY"
                    onChange={(e) => {
                      const next: Record<string, string> = {};
                      for (const [ok, ov] of Object.entries(override.env ?? {})) {
                        next[ok === k ? e.target.value : ok] = ov;
                      }
                      setOverride((o) => ({ ...o, env: next }));
                      setOverrideDirty(true);
                    }}
                    className="flex-1 bg-surface-container-lowest border border-outline-variant rounded-lg px-md py-sm text-on-surface placeholder-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-code-sm"
                  />
                  <input
                    type="text"
                    value={v}
                    placeholder="VALUE"
                    onChange={(e) => {
                      const next = { ...(override.env ?? {}), [k]: e.target.value };
                      setOverride((o) => ({ ...o, env: next }));
                      setOverrideDirty(true);
                    }}
                    className="flex-1 bg-surface-container-lowest border border-outline-variant rounded-lg px-md py-sm text-on-surface placeholder-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-code-sm"
                  />
                  <button
                    onClick={() => {
                      const next = { ...(override.env ?? {}) };
                      delete next[k];
                      setOverride((o) => ({ ...o, env: next }));
                      setOverrideDirty(true);
                    }}
                    className="text-error hover:brightness-110"
                  >
                    <span className="material-symbols-outlined text-[18px]">close</span>
                  </button>
                </div>
              ))}
              {Object.keys(override.env ?? {}).length === 0 && (
                <div className="bg-surface-container-lowest rounded-lg px-md py-sm border border-dashed border-outline-variant text-on-surface-variant font-body-sm">
                  No environment variables configured.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* LIVE TERMINAL */}
        <div className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden shadow-lg flex flex-col">
          <div className="flex justify-between items-center px-4 py-3 bg-zinc-900/80 border-b border-zinc-800 backdrop-blur-sm">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-zinc-400 text-[18px]">terminal</span>
              <span className="font-code-sm text-zinc-200 font-medium">Console Output</span>
              {isRunning && (
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(logs.map((l) => l.message).join("\n"));
                  toast("success", "Logs copied to clipboard");
                }}
                disabled={logs.length === 0}
                className="px-2 py-1 text-[11px] font-code-sm rounded text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 disabled:opacity-40 transition-all"
              >
                Copy
              </button>
              <button
                onClick={() => setFollow((f) => !f)}
                title={follow ? "Auto-scroll on" : "Auto-scroll off"}
                className={`px-2 py-1 text-[11px] font-code-sm rounded transition-all ${
                  follow ? "text-emerald-400 bg-zinc-800/60" : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800"
                }`}
              >
                {follow ? "Follow" : "Paused"}
              </button>
              <div className="w-px h-3 bg-zinc-800" />
              <button
                onClick={() => setLogs([])}
                className="px-2 py-1 text-[11px] font-code-sm rounded text-zinc-400 hover:text-red-400 hover:bg-zinc-800/50 transition-all"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="p-4 font-mono text-xs bg-zinc-950 min-h-[320px] max-h-[480px] overflow-y-auto selection:bg-zinc-700 select-text leading-relaxed">
            {logs.length === 0 ? (
              <div className="flex h-64 flex-col items-center justify-center text-zinc-600 gap-1 font-sans">
                <span className="material-symbols-outlined text-xl">{isRunning ? "hourglass_top" : "power_settings_new"}</span>
                <p className="text-[11px] tracking-wide font-medium">
                  {isRunning ? "Listening for dynamic log outputs..." : "Engine offline. Spin up the server to read logs."}
                </p>
              </div>
            ) : (
              logs.map((log, i) => (
                <div
                  key={i}
                  className={`whitespace-pre-wrap break-all py-0.5 border-l-2 pl-3 ${
                    log.stream === "stderr" ? "border-rose-500/40 bg-rose-950/10" : "border-transparent"
                  }`}
                >
                  {linkify(log.message, colorClass(log.stream, log.message))}
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </div>

          <div className="px-4 py-2 bg-zinc-900/40 border-t border-zinc-800/60 flex justify-between text-zinc-500 font-mono text-[10px]">
            <span>Buffer capacity: 500 lines</span>
            <span>{logs.length} metrics captured</span>
          </div>
        </div>
      </div>
    </div>
  );
}


interface InfoTileProps {
  icon: string;
  label: string;
  value: string;
  isCode?: boolean;
  clickable?: boolean;
  onClick?: () => void;
  highlight?: boolean;
}

function InfoTile({ icon, label, value, isCode = false, clickable = false, onClick, highlight = false }: InfoTileProps) {
  return (
    <button
      onClick={onClick}
      disabled={!clickable}
      title={value}
      className={`flex flex-col gap-1.5 bg-surface-container-lowest border border-outline-variant rounded-xl px-4 py-3 text-left transition-all ${
        clickable ? "hover:border-primary/40 hover:bg-primary-container/5 cursor-pointer group" : "cursor-default"
      }`}
    >
      <div className="flex items-center gap-2">
        <span className="material-symbols-outlined text-[15px] text-primary/70 group-hover:text-primary transition-colors">
          {icon}
        </span>
        <span className="text-on-surface-variant font-label-caps text-[10px] uppercase tracking-wider font-bold">{label}</span>
      </div>
      <span
        className={`block max-w-full truncate text-sm ${isCode ? "font-mono text-xs tracking-tight" : "font-body-md"} ${
          highlight ? "text-primary font-bold" : "text-on-surface"
        }`}
      >
        {value}
      </span>
    </button>
  );
}

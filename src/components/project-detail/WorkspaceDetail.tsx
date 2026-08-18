import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useProjects } from "../../context/ProjectsContext";
import type { Project, LogEntry } from "../../types";
import type { ProcessMetric } from "../../hooks/useProcessMetrics";
import Button from "../ui/Button";
import FrameworkIcon from "../ui/FrameworkIcon";
import { useToast } from "../ui/Toast";
import {
  ArrowDown,
  ArrowLeft,
  Braces,
  Copy,
  ExternalLink,
  Folder,
  Maximize2,
  Play,
  RefreshCw,
  Square,
  Terminal,
  X,
} from "../ui/icons";

const MAX_POINTS = 240;

const LEGEND_COLORS = [
  "bg-cyan-500",
  "bg-teal-500",
  "bg-violet-500",
  "bg-amber-500",
  "bg-sky-500",
  "bg-rose-500",
];

const LOG_PROJECT_COLORS = [
  "text-cyan-500",
  "text-teal-500",
  "text-violet-500",
  "text-amber-500",
  "text-sky-500",
  "text-rose-500",
];

const URL_RE = /(https?:\/\/[^\s]+)/g;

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

function logColorClass(stream: string, msg: string) {
  const lower = msg.toLowerCase();
  if (stream === "stderr") return "text-rose-400";
  if (lower.includes("error") || lower.includes("failed")) return "text-rose-400";
  if (lower.includes("warn")) return "text-amber-400";
  if (lower.includes("ready") || lower.includes("local:") || lower.includes("localhost")) {
    return "text-emerald-400";
  }
  if (lower.includes("vite") || lower.includes("npm")) return "text-sky-400";
  return "text-slate-300";
}

function formatMemCompact(bytes: number) {
  const mb = bytes / (1024 * 1024);
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)}G` : `${Math.round(mb)}M`;
}

function collectServiceIds(project: Project, byId: Map<string, Project>): string[] {
  const ids: string[] = [];
  for (const cid of project.children ?? []) {
    const child = byId.get(cid);
    if (!child) continue;
    if (child.kind === "workspace") ids.push(...collectServiceIds(child, byId));
    else ids.push(child.id);
  }
  return ids;
}

function MiniChart({ values, max, color }: { values: number[]; max: number; color: "primary" | "secondary" }) {
  const W = 320;
  const H = 40;
  const line = useMemo(() => {
    if (values.length === 0) return "";
    const step = W / Math.max(values.length - 1, 1);
    return values
      .map((v, i) => {
        const x = i * step;
        const y = H - (Math.min(v, max) / max) * H;
        return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }, [values, max]);
  const area = line ? `${line} L${W},${H} L0,${H} Z` : "";
  const stroke = color === "primary" ? "stroke-primary" : "stroke-secondary";
  const fill = color === "primary" ? "fill-primary/10" : "fill-secondary/10";

  if (values.length === 0) {
    return <div className="flex h-10 items-center justify-center text-[10px] font-code-sm text-on-surface-variant/60">Waiting for metrics…</div>;
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-10 w-full" preserveAspectRatio="none">
      <polygon points={area} className={fill} />
      <polyline
        points={line}
        fill="none"
        className={stroke}
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function WorkspaceStatusPill({ project }: { project: Project }) {
  if (project.status === "running") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-emerald-700/30 bg-emerald-900/10 text-emerald-400 font-code-sm text-[10px] font-medium uppercase tracking-wider">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 status-pulse" />
        Running
      </span>
    );
  }
  if (project.status === "partial") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-amber-600/30 bg-amber-900/10 text-amber-400 font-code-sm text-[10px] font-medium uppercase tracking-wider">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
        Partial
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-zinc-500/30 bg-zinc-500/10 text-zinc-400 font-code-sm text-[10px] font-medium uppercase tracking-wider">
      <span className="w-1.5 h-1.5 rounded-full bg-zinc-500" />
      Stopped
    </span>
  );
}

export default function WorkspaceDetail({ project }: { project: Project }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { projects, resourceStats, startProject, stopProject, restartProject, loadProjects } = useProjects();

  const byId = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const serviceIds = useMemo(() => collectServiceIds(project, byId), [project, byId]);

  const services = useMemo(() => {
    const out: { project: Project; depth: number }[] = [];
    const walk = (node: Project, depth: number) => {
      for (const cid of node.children ?? []) {
        const child = byId.get(cid);
        if (!child) continue;
        if (child.kind === "workspace") walk(child, depth + 1);
        else out.push({ project: child, depth });
      }
    };
    walk(project, 0);
    return out;
  }, [project, byId]);

  const [series, setSeries] = useState<ProcessMetric[]>([]);
  const buffer = useRef<ProcessMetric[]>([]);

  useEffect(() => {
    if (!resourceStats) return;
    let cpu = 0;
    let memory = 0;
    for (const id of serviceIds) {
      const s = resourceStats.processes?.[id];
      if (s) {
        cpu += s.cpu;
        memory += s.memory;
      }
    }
    const point: ProcessMetric = { timestamp: Date.now(), cpu, memory };
    const next = [...buffer.current, point];
    if (next.length > MAX_POINTS) next.splice(0, next.length - MAX_POINTS);
    buffer.current = next;
    setSeries(next);
  }, [resourceStats, serviceIds]);

  // ---- logs ----
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [logTab, setLogTab] = useState<string>("all");
  const [follow, setFollow] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!serviceIds.length) return;
    invoke<LogEntry[]>("get_all_logs")
      .then((all) => setLogs(all.filter((l) => serviceIds.includes(l.project_id))))
      .catch(() => undefined);
  }, [serviceIds]);

  useEffect(() => {
    if (!serviceIds.length) return;
    const un = listen<LogEntry>("process-log", (event) => {
      if (serviceIds.includes(event.payload.project_id)) {
        setLogs((prev) => [...prev.slice(-499), event.payload]);
      }
    });
    return () => {
      un.then((fn) => fn());
    };
  }, [serviceIds]);

  useEffect(() => {
    if (follow) bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs, follow, logTab]);

  const filteredLogs = useMemo(
    () => (logTab === "all" ? logs : logs.filter((l) => l.project_id === logTab)),
    [logs, logTab]
  );

  const handleCopyLogs = async () => {
    await navigator.clipboard.writeText(filteredLogs.map((l) => l.message).join("\n"));
    toast("success", "Logs copied to clipboard");
  };

  // ---- actions ----
  const runningCount = services.filter((s) => s.project.status === "running").length;

  const openVSCode = () =>
    invoke("open_in_vscode", { path: project.path }).catch((err) => toast("error", `VS Code: ${err}`));
  const openExplorer = () =>
    invoke("open_in_explorer", { path: project.path }).catch((err) => toast("error", String(err)));

  const handleStartAll = async () => {
    if (!(await startProject(project.id))) toast("error", "Failed to start services");
    else toast("info", `Starting ${project.name} services...`);
    await loadProjects();
  };
  const handleStopAll = async () => {
    if (!(await stopProject(project.id))) toast("error", "Failed to stop services");
    else toast("info", `${project.name} stopped`);
    await loadProjects();
  };
  const handleRestartAll = async () => {
    if (!(await restartProject(project.id))) toast("error", "Failed to restart services");
    else toast("info", `Restarting ${project.name} services...`);
    await loadProjects();
  };

  const act = async (fn: () => Promise<boolean>, msg: string) => {
    if (!(await fn())) toast("error", `Failed: ${msg}`);
    await loadProjects();
  };

  const cpuValues = series.map((s) => s.cpu);
  const memValues = series.map((s) => s.memory);
  const memPeak = memValues.reduce((a, b) => Math.max(a, b), 0);
  const memMax = Math.ceil(memPeak / (1024 * 1024)) * 1024 * 1024 || 1024 * 1024;
  const cpuAvg = cpuValues.length ? cpuValues.reduce((a, b) => a + b, 0) / cpuValues.length : 0;
  const cpuMax = cpuValues.length ? Math.max(...cpuValues) : 0;
  const memAvg = memValues.length ? memValues.reduce((a, b) => a + b, 0) / memValues.length : 0;

  const header = (
    <header className="shrink-0 border-b border-outline-variant bg-surface-container-low px-lg py-3">
      <div className="flex items-center justify-between gap-md">
        <div className="flex items-center gap-md min-w-0">
          <button
            onClick={() => navigate(-1)}
            className="h-8 w-8 shrink-0 rounded-md flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-variant transition-colors"
            title="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="font-headline-md text-headline-md text-on-surface font-bold truncate">{project.name}</h1>
              <WorkspaceStatusPill project={project} />
            </div>
            <div className="font-code-sm text-code-sm text-on-surface-variant truncate">
              {project.path}
              <span className="mx-2 text-outline-variant">|</span>
              {services.length} services · {runningCount} running
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={openVSCode}
            className="h-8 w-8 flex items-center justify-center rounded bg-surface-variant border border-outline-variant text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors"
            title="Open in VS Code"
          >
            <Braces className="h-4 w-4" />
          </button>
          <button
            onClick={openExplorer}
            className="h-8 w-8 flex items-center justify-center rounded bg-surface-variant border border-outline-variant text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors"
            title="Open Folder"
          >
            <Folder className="h-4 w-4" />
          </button>
          <div className="w-px h-5 bg-outline-variant mx-1" />
          <Button variant="outline" icon={Square} onClick={handleStopAll}>
            Stop
          </Button>
          <Button variant="outline" icon={RefreshCw} onClick={handleRestartAll}>
            Restart
          </Button>
          <Button variant="primary" icon={Play} onClick={handleStartAll}>
            Start All
          </Button>
        </div>
      </div>
    </header>
  );

  if (fullscreen) {
    return (
      <div className="flex flex-col h-full min-h-0">
        {header}
        <section className="flex flex-col flex-1 min-h-0 bg-[#060e20] border border-outline-variant rounded-lg overflow-hidden">
          {logHeader()}
          {logBody()}
        </section>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 h-full min-h-0">
      {header}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Services overview */}
        <section className="xl:col-span-7 flex flex-col bg-surface-container-low border border-outline-variant rounded-lg overflow-hidden">
          <div className="px-md py-2 border-b border-outline-variant bg-surface-container/50 flex justify-between items-center">
            <h2 className="font-body-md text-body-sm font-semibold text-on-surface">
              Services ({services.length})
            </h2>
            <span className="font-code-sm text-code-sm text-on-surface-variant">{runningCount} running</span>
          </div>

          <div className="flex items-center px-md py-2 border-b border-outline-variant/50 bg-surface-container/30">
            <Folder className="text-on-surface-variant h-4 w-4 mr-2" />
            <span className="font-code-sm text-code-sm font-semibold text-on-surface">{project.name}</span>
          </div>

          <div className="relative">
            {services.length === 0 && (
              <div className="px-md py-4 text-on-surface-variant font-body-sm text-body-sm">
                No runnable services discovered in this workspace yet.
              </div>
            )}
            {services.length > 0 && <div className="absolute left-[22px] top-0 bottom-4 w-px bg-outline-variant" />}
            {services.map(({ project: svc, depth }, idx) => {
              const isRunning = svc.status === "running";
              const isWeb = svc.service_type === "web_server";
              const stat = resourceStats?.processes?.[svc.id];
              const last = idx === services.length - 1;
              return (
                <div
                  key={svc.id}
                  className="relative flex items-center justify-between px-md py-2.5 hover:bg-surface-container-low transition-colors group"
                  style={{ paddingLeft: `${24 + depth * 20}px` }}
                >
                  {services.length > 1 && (
                    <div
                      className={`absolute left-[22px] w-px bg-outline-variant ${last ? "h-[50%]" : "bottom-0"}`}
                      style={{ top: 0 }}
                    />
                  )}
                  <div className="absolute left-[22px] top-[18px] w-4 h-px bg-outline-variant" />
                  <div
                    className="flex items-center gap-3 min-w-0 cursor-pointer"
                    onClick={() => navigate(`/project/${encodeURIComponent(svc.id)}`)}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        isRunning ? "bg-emerald-500" : "bg-zinc-500"
                      }`}
                    />
                    <FrameworkIcon project={svc} className="size-4 shrink-0" />
                    <span className="font-code-sm text-code-sm text-on-surface font-medium truncate">{svc.name}</span>
                    <span className="px-1.5 py-0.5 rounded bg-surface-variant border border-outline-variant text-on-surface-variant font-code-sm text-[10px]">
                      {svc.framework}
                    </span>
                    {isWeb && svc.port ? (
                      <span className="px-1.5 py-0.5 rounded bg-primary/10 border border-primary/40 text-primary font-code-sm text-[10px]">
                        :{svc.port}
                      </span>
                    ) : (
                      svc.pid != null && (
                        <span className="font-code-sm text-[10px] text-on-surface-variant">PID {svc.pid}</span>
                      )
                    )}
                  </div>
                  <div className="flex items-center gap-4 ml-auto">
                    <div className="hidden group-hover:flex items-center gap-1 mr-1">
                      {isRunning ? (
                        <>
                          <button
                            className="w-6 h-6 flex items-center justify-center rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-variant transition-colors"
                            title="Stop"
                            onClick={() => act(() => stopProject(svc.id), "stop")}
                          >
                            <Square className="h-3.5 w-3.5" />
                          </button>
                          <button
                            className="w-6 h-6 flex items-center justify-center rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-variant transition-colors"
                            title="Restart"
                            onClick={() => act(() => restartProject(svc.id), "restart")}
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                          </button>
                          {isWeb && svc.port && (
                            <button
                              className="w-6 h-6 flex items-center justify-center rounded text-primary hover:text-primary hover:bg-primary/10 transition-colors"
                              title="Open in Browser"
                              onClick={() =>
                                invoke("open_url", { url: `http://localhost:${svc.port}` }).catch(() => undefined)
                              }
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </>
                      ) : (
                        <button
                          className="w-6 h-6 flex items-center justify-center rounded text-primary hover:bg-primary/10 transition-colors"
                          title="Start"
                          onClick={() => act(() => startProject(svc.id), "start")}
                        >
                          <Play className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        className="w-6 h-6 flex items-center justify-center rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-variant transition-colors"
                        title="Logs"
                        onClick={() => setLogTab(svc.id)}
                      >
                        <Terminal className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="font-code-sm text-[11px] text-on-surface-variant w-[100px] text-right">
                      {stat ? (
                        <>
                          C<span className="text-on-surface">{Math.round(stat.cpu)}%</span> M
                          <span className="text-on-surface">{formatMemCompact(stat.memory)}</span>
                        </>
                      ) : (
                        <span className="opacity-40">C- M-</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Workspace resources */}
        <section className="xl:col-span-5 flex flex-col bg-surface-container-low border border-outline-variant rounded-lg overflow-hidden">
          <div className="px-md py-2 border-b border-outline-variant bg-surface-container/50">
            <h2 className="font-body-md text-body-sm font-semibold text-on-surface">Resources</h2>
          </div>
          <div className="p-md flex-1 flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="relative border border-outline-variant rounded bg-surface-container-lowest p-2.5 flex flex-col overflow-hidden">
                <div className="flex justify-between items-center mb-1.5 relative z-10">
                  <span className="font-code-sm text-[10px] text-on-surface-variant font-semibold">CPU</span>
                  <span className="font-code-sm text-[10px] text-on-surface-variant">
                    avg <span className="text-on-surface">{cpuValues.length ? `${cpuAvg.toFixed(0)}%` : "—"}</span> · max{" "}
                    <span className="text-on-surface">{cpuValues.length ? `${cpuMax.toFixed(0)}%` : "—"}</span>
                  </span>
                </div>
                <MiniChart values={cpuValues} max={100} color="primary" />
              </div>
              <div className="relative border border-outline-variant rounded bg-surface-container-lowest p-2.5 flex flex-col overflow-hidden">
                <div className="flex justify-between items-center mb-1.5 relative z-10">
                  <span className="font-code-sm text-[10px] text-on-surface-variant font-semibold">MEM</span>
                  <span className="font-code-sm text-[10px] text-on-surface-variant">
                    <span className="text-on-surface">{memValues.length ? formatMemCompact(memAvg) : "—"}</span>
                    {memValues.length > 0 && <span className="mx-1 text-outline-variant">·</span>}
                    {memValues.length > 0 && (
                      <span className="text-on-surface">{formatMemCompact(memPeak)}</span>
                    )}
                  </span>
                </div>
                <MiniChart values={memValues} max={memMax} color="secondary" />
              </div>
            </div>
            <div className="flex items-center gap-4 mt-auto border-t border-outline-variant pt-2 flex-wrap">
              {services.map(({ project: svc }, i) => (
                <div key={svc.id} className="flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${LEGEND_COLORS[i % LEGEND_COLORS.length]}`} />
                  <span className="font-code-sm text-[10px] text-on-surface-variant">{svc.name}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Live logs */}
      <section className="flex flex-col flex-1 min-h-[240px] bg-[#060e20] border border-outline-variant rounded-lg overflow-hidden">
        {logHeader()}
        {logBody()}
      </section>
    </div>
  );

  function logHeader() {
    return (
      <div className="flex justify-between items-end px-md pt-2 border-b border-outline-variant bg-surface-container">
        <div className="flex items-center min-w-0">
          <span className="font-body-sm font-semibold text-on-surface text-sm mr-4 mb-2 shrink-0">Live Logs</span>
          <div className="flex gap-1 overflow-x-auto no-scrollbar">
            <button
              onClick={() => setLogTab("all")}
              className={`px-3 py-1.5 font-code-sm text-[11px] border-b-2 transition-colors shrink-0 ${
                logTab === "all"
                  ? "text-primary border-primary font-medium"
                  : "text-on-surface-variant hover:text-on-surface border-transparent"
              }`}
            >
              All
            </button>
            {services.map(({ project: svc }) => (
              <button
                key={svc.id}
                onClick={() => setLogTab(svc.id)}
                className={`px-3 py-1.5 font-code-sm text-[11px] border-b-2 transition-colors shrink-0 ${
                  logTab === svc.id
                    ? "text-primary border-primary font-medium"
                    : "text-on-surface-variant hover:text-on-surface border-transparent"
                }`}
              >
                {svc.name}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-1 pb-1">
          <button
            onClick={() => setFollow((f) => !f)}
            title={follow ? "Follow logs on" : "Follow logs off"}
            className={`w-7 h-7 flex items-center justify-center rounded transition-colors ${
              follow ? "text-primary bg-primary/10 hover:bg-primary/20" : "text-on-surface-variant hover:bg-surface-variant"
            }`}
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={handleCopyLogs}
            title="Copy"
            className="w-7 h-7 flex items-center justify-center rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-variant transition-colors"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setLogs([])}
            title="Clear"
            className="w-7 h-7 flex items-center justify-center rounded text-on-surface-variant hover:text-rose-400 hover:bg-surface-variant transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
          <div className="w-px h-4 bg-outline-variant mx-1" />
          <button
            onClick={() => setFullscreen((f) => !f)}
            title="Fullscreen"
            className="w-7 h-7 flex items-center justify-center rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-variant transition-colors"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  function logBody() {
    return (
      <>
        <div className="flex-1 px-md py-2 overflow-y-auto no-scrollbar font-code-sm text-code-sm leading-relaxed break-all">
          {filteredLogs.length === 0 ? (
            <div className="flex h-32 flex-col items-center justify-center text-on-surface-variant/60 gap-1">
              <Terminal className="w-5 h-5" />
              <p className="text-[11px] tracking-wide">No logs for this workspace yet.</p>
            </div>
          ) : (
            filteredLogs.map((log, i) => {
              const svcIdx = serviceIds.indexOf(log.project_id);
              const prefixColor = svcIdx >= 0 ? LOG_PROJECT_COLORS[svcIdx % LOG_PROJECT_COLORS.length] : "text-on-surface-variant";
              const isErr = log.stream === "stderr" || /error|failed/i.test(log.message);
              const isWarn = /warn/i.test(log.message);
              return (
                <div
                  key={i}
                  className={`flex hover:bg-surface-container/40 px-1 -mx-1 rounded ${
                    isErr ? "bg-rose-900/10 border-l-2 border-rose-500" : isWarn ? "bg-amber-900/10 border-l-2 border-amber-500" : ""
                  }`}
                >
                  <span className="text-outline w-[140px] flex-shrink-0 select-none">
                    {new Date(log.timestamp).toISOString().replace("T", " ").slice(0, 19)}Z
                  </span>
                  <span className={`${prefixColor} w-[64px] flex-shrink-0 select-none`}>
                    [{log.project_name ?? log.project_id}]
                  </span>
                  <span className="flex-1">{linkify(log.message, logColorClass(log.stream, log.message))}</span>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>
        <div className="bg-surface-container border-t border-outline-variant px-md py-1.5 flex justify-between items-center font-code-sm text-[10px] text-on-surface-variant">
          <div className="flex items-center gap-2">
            <span className={`w-1.5 h-1.5 rounded-full ${runningCount > 0 ? "bg-emerald-500 status-pulse" : "bg-zinc-500"}`} />
            <span className="text-on-surface">{runningCount > 0 ? "Live" : "Idle"}</span>
            <span className="text-outline-variant">|</span>
            <span>{services.length} services</span>
          </div>
          <span>{filteredLogs.length} lines</span>
        </div>
      </>
    );
  }
}
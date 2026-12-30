import { memo, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { HealthStatus, LogEntry, Project } from "../../types";
import { formatMemory, formatRelativeTime } from "../../utils/format";
import { useLiveUptime } from "../../hooks/useLiveUptime";
import { PAGE_WIDTH, useFitPage } from "../../hooks/useFitPage";
import FrameworkIcon from "../ui/FrameworkIcon";
import { Download, ExternalLink, FileText, Play, RefreshCw, SlidersHorizontal, Square } from "../ui/icons";

export interface TileHandlers {
  onStart: (id: string) => Promise<void>;
  onStop: (id: string) => Promise<void>;
  onRestart: (id: string) => Promise<void>;
  onInstallDeps: (id: string) => Promise<void>;
  onSetEntryFile: (id: string) => Promise<void>;
}

interface ProjectTileProps extends TileHandlers {
  project: Project;
  health?: HealthStatus;
  mem?: number;
  conflict?: boolean;
}

/** The running site, drawn small. Clicks go to the tile, not the page. */
function PagePreview({ port, name }: { port: number; name: string }) {
  const { box, scale, height } = useFitPage();

  return (
    <div ref={box} className="relative h-full w-full overflow-hidden bg-white">
      {scale > 0 && (
        <iframe
          src={`http://localhost:${port}`}
          title={`${name} preview`}
          loading="lazy"
          tabIndex={-1}
          aria-hidden="true"
          sandbox="allow-scripts allow-same-origin"
          className="pointer-events-none absolute left-0 top-0 origin-top-left border-0"
          style={{ width: PAGE_WIDTH, height, transform: `scale(${scale})` }}
        />
      )}
    </div>
  );
}

/** Last few output lines, for servers with no page to show. */
function OutputPreview({ id }: { id: string }) {
  const [lines, setLines] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    const keep = (all: string[]) => all.filter((l) => l.trim() !== "").slice(-5);
    invoke<LogEntry[]>("get_project_logs", { id })
      .then((entries) => !cancelled && setLines(keep(entries.map((e) => e.message))))
      .catch(() => undefined);
    const unlisten = listen<LogEntry>("process-log", ({ payload }) => {
      if (payload.project_id === id) setLines((prev) => keep([...prev, payload.message]));
    });
    return () => {
      cancelled = true;
      unlisten.then((fn) => fn());
    };
  }, [id]);

  return (
    <div className="h-full w-full overflow-hidden bg-[#0d1420] p-3 font-code-sm text-[10px] leading-[17px] text-[#c9d3e3]">
      {lines.length === 0 ? <p>Waiting for output...</p> : lines.map((line, i) => <p key={i} className="truncate">{line}</p>)}
    </div>
  );
}

const ProjectTile = memo(function ProjectTile({
  project,
  health,
  mem,
  conflict,
  onStart,
  onStop,
  onRestart,
  onInstallDeps,
  onSetEntryFile,
}: ProjectTileProps) {
  const navigate = useNavigate();
  const uptime = useLiveUptime(project);
  const isRunning = project.status === "running";
  const isWeb = project.service_type === "web_server";
  const starting = isRunning && health === "starting";
  const detailPath = `/project/${encodeURIComponent(project.id)}`;

  const minutes = uptime == null ? null : Math.floor(uptime / 60);
  const since = minutes == null ? "" : minutes < 1 ? "" : minutes < 60 ? ` ${minutes}m` : ` ${Math.floor(minutes / 60)}h`;
  const [status, tone] = isRunning
    ? starting
      ? ["Starting", "text-amber-600 dark:text-amber-400"]
      : [`Running${since}`, "text-tertiary"]
    : conflict
      ? ["Port in use", "text-error"]
      : ["Stopped", "text-on-surface-variant"];

  const meta = isRunning
    ? mem != null ? formatMemory(mem) : ""
    : conflict
      ? `Port ${project.port} is taken`
      : project.last_run ? `Ran ${formatRelativeTime(project.last_run)}` : "Never run";

  const action = (label: string, Icon: typeof Play, run: () => void, disabled = false) => (
    <button
      type="button"
      className="icon-btn"
      aria-label={`${label} ${project.name}`}
      title={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        run();
      }}
    >
      <Icon className="w-3.5 h-3.5" />
    </button>
  );

  return (
    <article
      onClick={() => navigate(detailPath)}
      className="flex flex-col overflow-hidden rounded-xl border border-outline-variant bg-surface-container-low cursor-pointer transition-colors hover:border-primary/50"
    >
      <div className="relative h-32 shrink-0">
        {isRunning && isWeb && project.port && !starting ? (
          <PagePreview port={project.port} name={project.name} />
        ) : isRunning ? (
          <OutputPreview id={project.id} />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 bg-surface-container text-on-surface-variant">
            <FrameworkIcon project={project} className="w-7 h-7" />
            <span className="text-xs">Not running</span>
          </div>
        )}
        {project.port && (
          <span className="absolute right-2 bottom-2 rounded-[5px] bg-black/80 px-1.5 py-0.5 font-code-sm text-[11px] text-white">
            {project.port}
          </span>
        )}
      </div>

      <div className="px-2.5 pt-2 pb-1.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 min-w-0 text-[13px] font-semibold">
            <Link to={detailPath} onClick={(e) => e.stopPropagation()} className="truncate rounded">
              {project.name}
            </Link>
            {project.has_override && (
              <SlidersHorizontal className="w-3 h-3 shrink-0 text-on-surface-variant" aria-label="Custom command or port" />
            )}
          </h2>
          <span className={`shrink-0 text-[11.5px] font-medium ${tone}`}>{status}</span>
        </div>
        <div className="flex items-center justify-between gap-2 text-[11px] text-on-surface-variant">
          <span className="truncate">
            {project.framework}
            {meta && `, ${meta}`}
          </span>
          <span className="flex shrink-0">
            {isRunning ? (
              <>
                {isWeb && action("Open", ExternalLink, () => project.port && invoke("open_url", { url: `http://localhost:${project.port}` }), health !== "ready")}
                {action("Restart", RefreshCw, () => onRestart(project.id))}
                {action("Stop", Square, () => onStop(project.id))}
              </>
            ) : (
              <>
                {project.service_type !== "desktop" && action("Set entry file", FileText, () => onSetEntryFile(project.id))}
                {action("Install dependencies", Download, () => onInstallDeps(project.id))}
                {action("Start", Play, () => onStart(project.id))}
              </>
            )}
          </span>
        </div>
      </div>
    </article>
  );
});

export default ProjectTile;

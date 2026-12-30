import { memo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { invoke } from "@tauri-apps/api/core";
import type { HealthStatus, Project } from "../../types";
import { compactMemory } from "../../utils/format";
import FrameworkIcon from "../ui/FrameworkIcon";
import StatusBadge from "./StatusBadge";
import {
  Download,
  ExternalLink,
  FileText,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Square,
  Terminal,
  AlertTriangle,
} from "../ui/icons";

interface ProjectCardProps {
  project: Project;
  health?: HealthStatus;
  cpu?: number;
  mem?: number;
  conflict?: boolean;
  onStart: (id: string) => Promise<void>;
  onStop: (id: string) => Promise<void>;
  onRestart: (id: string) => Promise<void>;
  onInstallDeps: (id: string) => Promise<void>;
  onSetEntryFile: (id: string) => Promise<void>;
}

const RUNTIME_TONES: Record<string, string> = {
  node: "from-sky-400/20 to-blue-500/5 text-sky-300 border-sky-400/20",
  python: "from-emerald-400/20 to-teal-500/5 text-emerald-300 border-emerald-400/20",
  go: "from-cyan-400/20 to-sky-500/5 text-cyan-300 border-cyan-400/20",
  rust: "from-orange-400/20 to-amber-500/5 text-orange-300 border-orange-400/20",
};

function ResourceBar({ label, value, pct, tone }: { label: string; value: string; pct: number; tone: string }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="font-label-caps text-[10px] uppercase text-on-surface-variant">{label}</span>
        <span className="font-code-sm text-[11px] text-on-surface font-semibold">{value}</span>
      </div>
      <div className="h-1.5 rounded-full bg-surface-variant/60 overflow-hidden">
        <div
          className={`h-full rounded-full ${tone} transition-all duration-500`}
          style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
        />
      </div>
    </div>
  );
}

const ProjectCard = memo(function ProjectCard({
  project,
  health,
  cpu,
  mem,
  conflict,
  onStart,
  onStop,
  onRestart,
  onInstallDeps,
  onSetEntryFile,
}: ProjectCardProps) {
  const navigate = useNavigate();
  const isRunning = project.status === "running";
  const ready = health === "ready";
  const isWebServer = project.service_type === "web_server";

  const detailPath = `/project/${encodeURIComponent(project.id)}`;
  const openDetail = () => navigate(detailPath);
  const openUrl = () => project.port && invoke("open_url", { url: `http://localhost:${project.port}` });

  const cpuPct = cpu ?? 0;
  const memPct = mem != null ? Math.min(100, (mem / 1024 ** 3) * 100) : 0;
  const runtimeTone = RUNTIME_TONES[project.runtime] ?? "from-slate-400/20 to-zinc-500/5 text-slate-300 border-slate-400/20";

  const actionBtn =
    "p-1.5 rounded-md text-on-surface-variant hover:text-primary hover:bg-primary/10 transition-colors disabled:opacity-40 disabled:pointer-events-none";
  const actionBtnDanger = "p-1.5 rounded-md text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors";

  return (
    <div
      onClick={openDetail}
      className="group relative overflow-hidden rounded-xl border border-outline-variant bg-surface-container-low hover:border-primary/40 hover:shadow-xl hover:shadow-primary/5 transition-all duration-300 cursor-pointer animate-card-in"
    >
      {/* Status accent bar */}
      <div
        className={`absolute inset-x-0 top-0 h-0.5 transition-colors ${
          isRunning
            ? "bg-gradient-to-r from-primary via-tertiary to-secondary"
            : project.status === "partial"
              ? "bg-gradient-to-r from-secondary/70 to-secondary/20"
              : "bg-outline-variant/40"
        }`}
      />

      <div className="p-lg flex flex-col gap-md">
        {/* Header: icon tile + identity */}
        <div className="flex items-start justify-between gap-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`relative shrink-0 w-11 h-11 rounded-lg flex items-center justify-center border bg-gradient-to-br ${runtimeTone}`}
            >
              <FrameworkIcon project={project} className="w-6 h-6" />
              <span
                className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-surface-container-low ${
                  isRunning
                    ? "bg-tertiary status-pulse"
                    : project.status === "partial"
                      ? "bg-secondary"
                      : "bg-outline"
                }`}
              />
            </div>
            <div className="min-w-0">
              <h3 className="font-body-md text-body-md text-on-surface font-semibold truncate group-hover:text-primary transition-colors">
                <Link
                  to={detailPath}
                  onClick={(e) => e.stopPropagation()}
                  className="rounded"
                >
                  {project.name}
                </Link>
              </h3>
              <p className="font-label-caps text-[10px] uppercase text-on-surface-variant truncate">
                {project.group} · {project.framework}
              </p>
            </div>
          </div>
          <StatusBadge project={project} health={health} />
        </div>

        {/* Port / PID + badges */}
        <div className="flex items-center gap-sm flex-wrap">
          {isWebServer ? (
            <button
              onClick={(e) => {
                e.stopPropagation();
                openUrl();
              }}
              title={project.port ? `Open http://localhost:${project.port}` : "No port assigned"}
              className={`inline-flex items-center gap-1 font-code-sm text-[12px] px-2 py-0.5 rounded-md border transition-colors ${
                project.port
                  ? "text-primary border-primary/30 bg-primary/10 hover:bg-primary/20"
                  : "text-on-surface-variant border-outline-variant/60 bg-surface-variant/40"
              }`}
            >
              {project.port ? `:${project.port}` : "Auto"}
              {project.port && <ExternalLink className="w-3 h-3" />}
            </button>
          ) : project.pid ? (
            <span className="inline-flex items-center font-code-sm text-[12px] px-2 py-0.5 rounded-md border border-outline-variant/60 bg-surface-variant/40 text-on-surface-variant">
              PID {project.pid}
            </span>
          ) : null}

          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-surface-container-high border border-outline-variant/40 font-label-caps text-[10px] uppercase font-bold text-on-surface-variant">
            {project.runtime}
          </span>

          {project.has_override && (
            <span
              title="Has custom overrides configured"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-primary/30 bg-primary-container/20 text-primary font-label-caps text-[10px] uppercase font-bold"
            >
              <SlidersHorizontal className="w-3 h-3" />
              Custom
            </span>
          )}

          {conflict && (
            <span
              title="Port already in use by another project"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-error/40 bg-error/10 text-error font-label-caps text-[10px] uppercase font-bold"
            >
              <AlertTriangle className="w-3 h-3" />
              Port conflict
            </span>
          )}
        </div>

        {/* Resource bars */}
        <div className="grid grid-cols-2 gap-md">
          <ResourceBar
            label="CPU"
            value={cpu != null ? `${cpu.toFixed(0)}%` : "-"}
            pct={cpuPct}
            tone={isRunning ? "bg-tertiary" : "bg-outline/60"}
          />
          <ResourceBar
            label="Memory"
            value={mem != null ? compactMemory(mem) : "-"}
            pct={memPct}
            tone={isRunning ? "bg-primary" : "bg-outline/60"}
          />
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 pt-sm border-t border-outline-variant/40">
          {isRunning ? (
            <>
              <button
                className={actionBtn}
                title="Restart"
                onClick={(e) => {
                  e.stopPropagation();
                  onRestart(project.id);
                }}
              >
                <RefreshCw className="w-[16px] h-[16px]" />
              </button>
              <button
                className={actionBtnDanger}
                title="Stop"
                onClick={(e) => {
                  e.stopPropagation();
                  onStop(project.id);
                }}
              >
                <Square className="w-[16px] h-[16px]" />
              </button>
              {isWebServer && (
                <button
                  className={actionBtn}
                  title="Open"
                  disabled={!ready}
                  onClick={(e) => {
                    e.stopPropagation();
                    openUrl();
                  }}
                >
                  <ExternalLink className="w-[16px] h-[16px]" />
                </button>
              )}
            </>
          ) : (
            <>
              <button
                className="p-1.5 rounded-md text-on-surface-variant hover:text-tertiary hover:bg-tertiary/10 transition-colors"
                title="Start"
                onClick={(e) => {
                  e.stopPropagation();
                  onStart(project.id);
                }}
              >
                <Play className="w-[16px] h-[16px]" />
              </button>
              {project.service_type !== "desktop" && (
                <button
                  className={actionBtn}
                  title="Set entry file"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSetEntryFile(project.id);
                  }}
                >
                  <FileText className="w-[16px] h-[16px]" />
                </button>
              )}
              <button
                className={actionBtn}
                title="Install dependencies"
                onClick={(e) => {
                  e.stopPropagation();
                  onInstallDeps(project.id);
                }}
              >
                <Download className="w-[16px] h-[16px]" />
              </button>
            </>
          )}
          <button
            className={`${actionBtn} ml-auto`}
            title="Open details & logs"
            onClick={(e) => {
              e.stopPropagation();
              openDetail();
            }}
          >
            <Terminal className="w-[16px] h-[16px]" />
          </button>
        </div>
      </div>
    </div>
  );
});

export default ProjectCard;
import { memo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { invoke } from "@tauri-apps/api/core";
import type { HealthStatus, Project } from "../../types";
import { compactMemory } from "../../utils/format";
import {
  RefreshCw,
  Square,
  ExternalLink,
  Play,
  Download,
  FileText,
  SlidersHorizontal,
  Terminal,
  AlertTriangle,
} from "../ui/icons";

interface ProjectRowProps {
  project: Project;
  health?: HealthStatus;
  depth?: number;
  cpu?: number;
  mem?: number;
  conflict?: boolean;
  onStart: (id: string) => Promise<void>;
  onStop: (id: string) => Promise<void>;
  onRestart: (id: string) => Promise<void>;
  onInstallDeps: (id: string) => Promise<void>;
  onSetEntryFile: (id: string) => Promise<void>;
}

const ProjectRow = memo(function ProjectRow({
  project,
  health,
  depth = 0,
  cpu,
  mem,
  conflict,
  onStart,
  onStop,
  onRestart,
  onInstallDeps,
  onSetEntryFile,
}: ProjectRowProps) {
  const navigate = useNavigate();
  const isRunning = project.status === "running";
  const ready = health === "ready";
  const isWebServer = project.service_type === "web_server";
  const indent = { paddingLeft: `${16 + depth * 16}px` };

  const detailPath = `/project/${encodeURIComponent(project.id)}`;
  const openDetail = () => navigate(detailPath);
  const openUrl = () => project.port && invoke("open_url", { url: `http://localhost:${project.port}` });

  return (
    <div
      onClick={openDetail}
      style={indent}
      className="flex items-center px-md py-1.5 hover:bg-surface-container-highest transition-colors group cursor-pointer"
    >
      <span
        className={`w-1.5 h-1.5 rounded-full mr-3 shrink-0 ${
          project.status === "running"
            ? "bg-tertiary-container status-pulse"
            : project.status === "partial"
              ? "bg-secondary-container"
              : "bg-outline"
        }`}
      />
      <Link
        to={detailPath}
        onClick={(e) => e.stopPropagation()}
        className="text-[13px] text-on-surface min-w-[120px] mr-2 truncate rounded"
      >
        {project.name}
      </Link>
      {project.has_override && (
        <span
          title="Has custom overrides configured"
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-primary/30 bg-primary-container/20 text-primary font-label-caps text-[10px] uppercase font-bold shrink-0 mr-2"
        >
          <SlidersHorizontal className="w-3 h-3" />
          Custom
        </span>
      )}
      <span className="px-2 py-0.5 rounded bg-surface border border-outline-variant text-[11px] font-code-sm text-on-surface-variant mr-4 shrink-0">
        {project.framework}
      </span>
      {isWebServer ? (
        <button
          type="button"
          disabled={!project.port}
          onClick={(e) => {
            e.stopPropagation();
            openUrl();
          }}
          title={project.port ? `Open http://localhost:${project.port}` : "No port assigned"}
          className={`font-code-sm text-[12px] shrink-0 ${
            project.port ? "text-primary hover:underline cursor-pointer" : "text-on-surface-variant"
          }`}
        >
          {project.port ? `:${project.port}` : "Auto"}
        </button>
      ) : project.pid ? (
        <span className="font-code-sm text-[12px] text-on-surface-variant shrink-0">PID {project.pid}</span>
      ) : null}
      {conflict && (
        <span
          title="Port already in use by another project"
          className="inline-flex items-center gap-1 px-1.5 py-0.5 ml-2 rounded border border-error/40 bg-error/10 text-error font-label-caps text-[10px] uppercase font-bold shrink-0"
        >
          <AlertTriangle className="w-3 h-3" />
          conflict
        </span>
      )}
      <div className="ml-auto flex items-center gap-6 font-code-sm text-[12px] text-on-surface-variant shrink-0">
        <span className="w-16 text-right">{cpu != null ? `C:${cpu.toFixed(0)}%` : "-"}</span>
        <span className="w-16 text-right">{mem != null ? `M:${compactMemory(mem)}` : "-"}</span>
        <div className="flex items-center gap-1 ml-4 w-[130px] justify-end opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
          {isRunning ? (
            <>
              <button
                className="p-0.5 hover:text-tertiary"
                title="Restart"
                onClick={(e) => {
                  e.stopPropagation();
                  onRestart(project.id);
                }}
              >
                <RefreshCw className="w-[16px] h-[16px]" />
              </button>
              <button
                className="p-0.5 hover:text-error"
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
                  className="p-0.5 hover:text-primary disabled:opacity-40"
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
              <button
                className="p-0.5 hover:text-primary"
                title="Logs"
                onClick={(e) => {
                  e.stopPropagation();
                  openDetail();
                }}
              >
                <Terminal className="w-[16px] h-[16px]" />
              </button>
            </>
          ) : (
            <>
              <button
                className="p-0.5 hover:text-tertiary"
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
                  className="p-0.5 hover:text-primary"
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
                className="p-0.5 hover:text-primary"
                title="Install dependencies"
                onClick={(e) => {
                  e.stopPropagation();
                  onInstallDeps(project.id);
                }}
              >
                <Download className="w-[16px] h-[16px]" />
              </button>
              <button
                className="p-0.5 hover:text-primary"
                title="Logs"
                onClick={(e) => {
                  e.stopPropagation();
                  openDetail();
                }}
              >
                <Terminal className="w-[16px] h-[16px]" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
});

export default ProjectRow;
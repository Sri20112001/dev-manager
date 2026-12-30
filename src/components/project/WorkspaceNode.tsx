import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { invoke } from "@tauri-apps/api/core";
import type { HealthStatus, Project, ResourceStats } from "../../types";
import { compactMemory } from "../../utils/format";
import { countServices } from "../../utils/projects";
import ProjectRow from "./ProjectRow";
import { ChevronRight, Folder, Play, RefreshCw, Square, Terminal } from "../ui/icons";

export interface TreeHandlers {
  onStart: (id: string) => Promise<void>;
  onStop: (id: string) => Promise<void>;
  onRestart: (id: string) => Promise<void>;
  onInstallDeps: (id: string) => Promise<void>;
  onSetEntryFile: (id: string) => Promise<void>;
}

interface WorkspaceNodeProps {
  project: Project;
  projectsById: Map<string, Project>;
  health?: Record<string, HealthStatus>;
  depth?: number;
  resourceStats?: ResourceStats | null;
  busyPorts?: Map<number, string>;
  handlers: TreeHandlers;
}

const svcDot = (p: Project) =>
  p.status === "running" ? "bg-tertiary-container status-pulse" : p.status === "partial" ? "bg-secondary-container" : "bg-outline";

export default function WorkspaceNode({
  project,
  projectsById,
  health = {},
  depth = 0,
  resourceStats = null,
  busyPorts = new Map(),
  handlers,
}: WorkspaceNodeProps) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(true);

  const children = (project.children ?? [])
    .map((cid) => projectsById.get(cid))
    .filter((p): p is Project => !!p && p.kind === "service");

  const childWorkspaces = (project.children ?? [])
    .map((cid) => projectsById.get(cid))
    .filter((p): p is Project => !!p && p.kind === "workspace");

  const { running: runningCount, total: totalSvc } = countServices(project, projectsById);
  const stats = children
    .map((c) => resourceStats?.processes?.[c.id])
    .filter((s): s is NonNullable<ResourceStats["processes"][string]> => !!s);
  const cpu = stats.reduce((acc, s) => acc + s.cpu, 0);
  const mem = stats.reduce((acc, s) => acc + s.memory, 0);
  const hasStats = stats.length > 0;

  const openFolder = () => invoke("open_in_explorer", { path: project.path }).catch(() => undefined);
  const openDetail = () => navigate(`/project/${encodeURIComponent(project.id)}`);
  const indent = { marginLeft: `${depth * 16}px` };

  if (!open) {
    return (
      <div
        style={indent}
        className="group flex items-center px-md py-2 rounded border border-transparent hover:border-outline-variant hover:bg-surface-container transition-colors"
      >
        <button
          onClick={(e) => {
            e.stopPropagation();
            setOpen(true);
          }}
          className="mr-2 text-on-surface-variant hover:text-on-surface"
          title="Expand"
        >
          <ChevronRight className="w-[18px] h-[18px]" />
        </button>
        <span className={`w-2 h-2 rounded-full ${svcDot(project)} mr-3 shrink-0`} />
        <button
          onClick={openDetail}
          className="text-[14px] text-on-surface-variant truncate hover:text-primary transition-colors"
          title="Open workspace details"
        >
          {project.name}
        </button>
        <div className="ml-auto flex items-center gap-6 font-code-sm text-[12px] text-on-surface-variant shrink-0">
          <span className="w-20 text-right">{runningCount}/{totalSvc} svcs</span>
          <span className="w-16 text-right">{hasStats ? `C:${cpu.toFixed(0)}%` : "-"}</span>
          <span className="w-16 text-right">{hasStats ? `M:${compactMemory(mem)}` : "-"}</span>
          <div className="flex items-center gap-1 ml-4 w-[130px] justify-end opacity-0 group-hover:opacity-100 transition-opacity">
            <button className="hover:text-tertiary" title="Start" onClick={() => handlers.onStart(project.id)}>
              <Play className="w-[16px] h-[16px]" />
            </button>
            <div className="w-px h-3 bg-outline-variant mx-1" />
            <button className="hover:text-primary" title="Open Folder" onClick={openFolder}>
              <Folder className="w-[16px] h-[16px]" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={indent} className="rounded bg-surface-container border border-outline-variant group">
      <div className="flex items-center px-md py-2 border-b border-outline-variant/50">
        <button
          onClick={(e) => {
            e.stopPropagation();
            setOpen(false);
          }}
          className="mr-2 text-on-surface-variant hover:text-on-surface"
          title="Collapse"
        >
          <ChevronRight className="w-[18px] h-[18px] rotate-90 transition-transform duration-150" />
        </button>
        <span className={`w-2 h-2 rounded-full ${svcDot(project)} mr-3 shrink-0`} />
        <button
          onClick={openDetail}
          className="font-medium text-on-surface truncate hover:text-primary transition-colors"
          title="Open workspace details"
        >
          {project.name}
        </button>
        <div className="ml-auto flex items-center gap-6 font-code-sm text-[12px] text-on-surface-variant shrink-0">
          <span className="w-20 text-right">{runningCount}/{totalSvc} svcs</span>
          <span className="w-16 text-right">{hasStats ? `C:${cpu.toFixed(0)}%` : "-"}</span>
          <span className="w-16 text-right">{hasStats ? `M:${compactMemory(mem)}` : "-"}</span>
          <div className="flex items-center gap-1 ml-4 w-[130px] justify-end opacity-0 group-hover:opacity-100 transition-opacity">
            <button className="hover:text-tertiary" title="Restart all" onClick={() => handlers.onRestart(project.id)}>
              <RefreshCw className="w-[16px] h-[16px]" />
            </button>
            <button className="hover:text-error" title="Stop all" onClick={() => handlers.onStop(project.id)}>
              <Square className="w-[16px] h-[16px]" />
            </button>
            <div className="w-px h-3 bg-outline-variant mx-1" />
            <button className="hover:text-primary" title="Open Folder" onClick={openFolder}>
              <Folder className="w-[16px] h-[16px]" />
            </button>
            <button className="hover:text-primary" title="Logs" onClick={openDetail}>
              <Terminal className="w-[16px] h-[16px]" />
            </button>
          </div>
        </div>
      </div>
      <div className="py-1">
        {childWorkspaces.map((child) => (
          <WorkspaceNode
            key={child.id}
            project={child}
            projectsById={projectsById}
            health={health}
            depth={depth + 1}
            resourceStats={resourceStats}
            busyPorts={busyPorts}
            handlers={handlers}
          />
        ))}
        {children.map((child) => {
          const s = resourceStats?.processes?.[child.id];
          const conflict = child.status !== "running" && child.port != null && busyPorts.has(child.port);
          return (
            <ProjectRow
              key={child.id}
              project={child}
              health={health[child.id]}
              depth={depth + 1}
              cpu={s?.cpu}
              mem={s?.memory}
              conflict={conflict}
              onStart={handlers.onStart}
              onStop={handlers.onStop}
              onRestart={handlers.onRestart}
              onInstallDeps={handlers.onInstallDeps}
              onSetEntryFile={handlers.onSetEntryFile}
            />
          );
        })}
      </div>
    </div>
  );
}
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { HealthStatus, Project, ResourceStats } from "../../types";
import type { SortKey } from "../ui/searchOptions";
import { useProjectsStore } from "../../context/ProjectsContext";
import ProjectCard from "./ProjectCard";
import WorkspaceActions from "./WorkspaceActions";
import { countServices } from "../../utils/projects";
import { ChevronDown, FolderOpen, Play, Square, Workflow } from "../ui/icons";

interface ProjectGridProps {
  projects: Project[];
  health?: Record<string, HealthStatus>;
  sortKey?: SortKey;
  sortDir?: "asc" | "desc";
  onStart: (id: string) => Promise<void>;
  onStop: (id: string) => Promise<void>;
  onRestart: (id: string) => Promise<void>;
  onInstallDeps: (id: string) => Promise<void>;
  onSetEntryFile: (id: string) => Promise<void>;
  onStartGroup: (group: string) => Promise<void>;
  onStopGroup: (group: string) => Promise<void>;
}

const isActiveStatus = (p: Project) => p.status === "running" || p.status === "partial";

function buildBusyPorts(projects: Project[]): Map<number, string> {
  const busy = new Map<number, string>();
  for (const p of projects) {
    if (p.status === "running" && p.port != null) busy.set(p.port, p.name);
  }
  return busy;
}

function groupValue(key: SortKey, group: string, items: Project[]): string | number {
  switch (key) {
    case "group":
      return group;
    case "name":
      return items.map((p) => p.name).sort()[0] ?? group;
    case "framework":
      return items.map((p) => p.framework).sort()[0] ?? "";
    case "port": {
      const ports = items.map((p) => p.port ?? null).filter((x): x is number => x !== null);
      return ports.length ? Math.min(...ports) : Number.POSITIVE_INFINITY;
    }
    case "status":
      return items.some(isActiveStatus) ? "running" : "stopped";
  }
}

function compareValues(a: string | number, b: string | number): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b));
}

function itemValue(key: SortKey, p: Project): string | number {
  switch (key) {
    case "group":
      return p.group;
    case "name":
      return p.name;
    case "framework":
      return p.framework;
    case "port":
      return p.port ?? Number.POSITIVE_INFINITY;
    case "status":
      return isActiveStatus(p) ? "running" : "stopped";
  }
}

function WorkspaceBlock({
  project,
  depth = 0,
  projectsById,
  health,
  resourceStats,
  busyPorts,
  onStart,
  onStop,
  onRestart,
  onInstallDeps,
  onSetEntryFile,
}: {
  project: Project;
  depth?: number;
  projectsById: Map<string, Project>;
  health?: Record<string, HealthStatus>;
  resourceStats?: ResourceStats | null;
  busyPorts?: Map<number, string>;
  onStart: (id: string) => Promise<void>;
  onStop: (id: string) => Promise<void>;
  onRestart: (id: string) => Promise<void>;
  onInstallDeps: (id: string) => Promise<void>;
  onSetEntryFile: (id: string) => Promise<void>;
}) {
  const navigate = useNavigate();
  const children = (project.children ?? [])
    .map((cid) => projectsById.get(cid))
    .filter((p): p is Project => !!p && p.kind === "service");

  const { running: runningCount, total: serviceCount } = countServices(project, projectsById);
  const childWorkspaces = (project.children ?? [])
    .map((cid) => projectsById.get(cid))
    .filter((p): p is Project => !!p && p.kind === "workspace");

  const openDetail = () => navigate(`/project/${encodeURIComponent(project.id)}`);

  return (
    <div className="animate-card-in rounded-xl border border-outline-variant bg-surface-container-low overflow-hidden">
      <div className="flex items-center gap-3 px-lg py-md bg-surface-container/80 border-b border-outline-variant/50">
        <span className="relative flex items-center justify-center w-10 h-10 rounded-lg bg-secondary/10 text-secondary border border-secondary/20 shrink-0">
          <Workflow className="w-5 h-5" />
          <span
            className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-surface-container-low ${
              runningCount > 0 ? "bg-tertiary status-pulse" : "bg-outline"
            }`}
          />
        </span>
        <button onClick={openDetail} className="min-w-0 text-left group/w flex-1">
          <h3 className="font-body-md text-body-md text-on-surface font-semibold truncate group-hover/w:text-primary transition-colors">
            {project.name}
          </h3>
          <p className="font-label-caps text-[10px] uppercase text-on-surface-variant">
            Workspace · {runningCount}/{serviceCount} services running
          </p>
        </button>
        <span
          className={`font-code-sm text-[12px] px-2 py-0.5 rounded-md border ${
            runningCount > 0
              ? "text-tertiary border-tertiary/30 bg-tertiary/10"
              : "text-on-surface-variant border-outline-variant/60 bg-surface-variant/40"
          }`}
        >
          {runningCount}/{serviceCount}
        </span>
        <WorkspaceActions project={project} onStart={onStart} onStop={onStop} onRestart={onRestart} />
      </div>

      <div className={`flex flex-col gap-sm ${depth > 0 ? "p-sm" : "p-lg"}`}>
        {childWorkspaces.map((w) => (
          <WorkspaceBlock
            key={w.id}
            project={w}
            depth={depth + 1}
            projectsById={projectsById}
            health={health}
            resourceStats={resourceStats}
            busyPorts={busyPorts}
            onStart={onStart}
            onStop={onStop}
            onRestart={onRestart}
            onInstallDeps={onInstallDeps}
            onSetEntryFile={onSetEntryFile}
          />
        ))}
        {children.map((child) => {
          const s = resourceStats?.processes?.[child.id];
          const conflict =
            child.status !== "running" &&
            child.port != null &&
            busyPorts?.has(child.port);
          return (
            <ProjectCard
              key={child.id}
              project={child}
              health={health?.[child.id]}
              cpu={s?.cpu}
              mem={s?.memory}
              conflict={conflict}
              onStart={onStart}
              onStop={onStop}
              onRestart={onRestart}
              onInstallDeps={onInstallDeps}
              onSetEntryFile={onSetEntryFile}
            />
          );
        })}
        {children.length === 0 && childWorkspaces.length === 0 && (
          <p className="font-body-sm text-body-sm text-on-surface-variant">No services detected in this workspace.</p>
        )}
      </div>
    </div>
  );
}

function GroupSection({
  group,
  items,
  isOpen,
  onToggle,
  health,
  resourceStats,
  busyPorts,
  sortKey,
  sortDir,
  onStart,
  onStop,
  onRestart,
  onInstallDeps,
  onSetEntryFile,
  onStartGroup,
  onStopGroup,
}: {
  group: string;
  items: Project[];
  isOpen: boolean;
  onToggle: () => void;
  health?: Record<string, HealthStatus>;
  resourceStats?: ResourceStats | null;
  busyPorts?: Map<number, string>;
  sortKey?: SortKey;
  sortDir?: "asc" | "desc";
  onStart: (id: string) => Promise<void>;
  onStop: (id: string) => Promise<void>;
  onRestart: (id: string) => Promise<void>;
  onInstallDeps: (id: string) => Promise<void>;
  onSetEntryFile: (id: string) => Promise<void>;
  onStartGroup: (group: string) => Promise<void>;
  onStopGroup: (group: string) => Promise<void>;
}) {
  const services = items.filter((p) => p.kind === "service");
  const running = services.filter(isActiveStatus).length;
  const stopped = services.length - running;
  const byId = new Map(items.map((p) => [p.id, p]));

  const sorted = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    const arr = [...items];
    if (sortKey) {
      arr.sort((a, b) => compareValues(itemValue(sortKey, a), itemValue(sortKey, b)) * dir);
    } else {
      arr.sort((a, b) => a.name.localeCompare(b.name));
    }
    return arr;
  }, [items, sortKey, sortDir]);

  const roots = sorted.filter((p) => p.parent_id == null || !byId.has(p.parent_id));

  return (
    <section className="flex flex-col gap-lg">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggle}
          title={isOpen ? "Collapse group" : "Expand group"}
          className="flex items-center justify-center w-8 h-8 rounded-lg bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface hover:bg-surface-container-highest transition-colors shrink-0"
        >
          <ChevronDown className={`w-[18px] h-[18px] transition-transform duration-150 ${isOpen ? "" : "-rotate-90"}`} />
        </button>
        <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-primary/10 text-primary border border-primary/20 shrink-0">
          <FolderOpen className="w-[18px] h-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-headline-md text-[16px] font-bold text-on-surface uppercase tracking-wider truncate">
            {group}
          </h2>
          <p className="font-code-sm text-[11px] text-on-surface-variant">
            {services.length} projects
            {running > 0 && (
              <>
                {" "}· <span className="text-tertiary font-semibold">{running} running</span>
              </>
            )}
            {stopped > 0 && <> · {stopped} stopped</>}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {stopped > 0 && (
            <button
              type="button"
              onClick={() => onStartGroup(group)}
              title="Start group"
              className="p-2 rounded-lg text-on-surface-variant hover:text-tertiary hover:bg-tertiary/10 transition-colors"
            >
              <Play className="w-[16px] h-[16px]" />
            </button>
          )}
          {running > 0 && (
            <button
              type="button"
              onClick={() => onStopGroup(group)}
              title="Stop group"
              className="p-2 rounded-lg text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors"
            >
              <Square className="w-[16px] h-[16px]" />
            </button>
          )}
        </div>
      </div>

      {isOpen && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter items-start">
          {roots.map((root) => {
            if (root.kind === "workspace") {
              return (
                <WorkspaceBlock
                  key={root.id}
                  project={root}
                  projectsById={byId}
                  health={health}
                  resourceStats={resourceStats}
                  busyPorts={busyPorts}
                  onStart={onStart}
                  onStop={onStop}
                  onRestart={onRestart}
                  onInstallDeps={onInstallDeps}
                  onSetEntryFile={onSetEntryFile}
                />
              );
            }
            const s = resourceStats?.processes?.[root.id];
            const conflict = root.status !== "running" && root.port != null && busyPorts?.has(root.port);
            return (
              <ProjectCard
                key={root.id}
                project={root}
                health={health?.[root.id]}
                cpu={s?.cpu}
                mem={s?.memory}
                conflict={conflict}
                onStart={onStart}
                onStop={onStop}
                onRestart={onRestart}
                onInstallDeps={onInstallDeps}
                onSetEntryFile={onSetEntryFile}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}

export default function ProjectGrid({
  projects,
  health = {},
  sortKey,
  sortDir = "asc",
  onStart,
  onStop,
  onRestart,
  onInstallDeps,
  onSetEntryFile,
  onStartGroup,
  onStopGroup,
}: ProjectGridProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const resourceStats = useProjectsStore((s) => s.resourceStats);

  const busyPorts = useMemo(() => buildBusyPorts(projects), [projects]);

  const groups = useMemo(() => {
    const map = new Map<string, Project[]>();
    for (const p of projects) {
      if (!map.has(p.group)) map.set(p.group, []);
      map.get(p.group)!.push(p);
    }
    const dir = sortDir === "asc" ? 1 : -1;
    const entries = [...map.entries()];
    if (sortKey) {
      for (const [, items] of entries) {
        items.sort((a, b) => compareValues(itemValue(sortKey, a), itemValue(sortKey, b)) * dir);
      }
      entries.sort((a, b) => compareValues(groupValue(sortKey, a[0], a[1]), groupValue(sortKey, b[0], b[1])) * dir);
    } else {
      for (const [, items] of entries) {
        items.sort((a, b) => a.name.localeCompare(b.name));
      }
      entries.sort((a, b) => a[0].localeCompare(b[0]));
    }
    return entries;
  }, [projects, sortKey, sortDir]);

  const isOpen = (group: string) => expanded[group] ?? true;
  const toggle = (group: string) => setExpanded((e) => ({ ...e, [group]: !(e[group] ?? true) }));

  return (
    <div className="flex flex-col gap-xl">
      {groups.map(([group, items]) => (
        <GroupSection
          key={group}
          group={group}
          items={items}
          isOpen={isOpen(group)}
          onToggle={() => toggle(group)}
          health={health}
          resourceStats={resourceStats}
          busyPorts={busyPorts}
          sortKey={sortKey}
          sortDir={sortDir}
          onStart={onStart}
          onStop={onStop}
          onRestart={onRestart}
          onInstallDeps={onInstallDeps}
          onSetEntryFile={onSetEntryFile}
          onStartGroup={onStartGroup}
          onStopGroup={onStopGroup}
        />
      ))}
      {groups.length === 0 && (
        <div className="text-on-surface-variant font-body-sm text-body-sm py-8 text-center">No projects in view.</div>
      )}
    </div>
  );
}
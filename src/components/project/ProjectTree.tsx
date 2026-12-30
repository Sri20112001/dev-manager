import { useMemo, useState } from "react";
import type { Project, HealthStatus } from "../../types";
import type { SortKey } from "../ui/searchOptions";
import { useProjectsStore } from "../../context/ProjectsContext";
import GroupHeader from "./GroupHeader";
import ProjectRow from "./ProjectRow";
import WorkspaceNode, { TreeHandlers } from "./WorkspaceNode";

interface ProjectTreeProps {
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

const hasConflict = (p: Project, busy: Map<number, string>) =>
  p.status !== "running" && p.port != null && busy.has(p.port);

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

export default function ProjectTree({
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
}: ProjectTreeProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const resourceStats = useProjectsStore((s) => s.resourceStats);

  const busyPorts = useMemo(() => buildBusyPorts(projects), [projects]);

  const byId = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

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

  const handlers: TreeHandlers = { onStart, onStop, onRestart, onInstallDeps, onSetEntryFile };

  return (
    <div className="flex flex-col gap-lg">
      {groups.map(([group, items]) => {
        const services = items.filter((p) => p.kind === "service");
        const active = services.filter(isActiveStatus).length;
        const open = isOpen(group);
        const roots = items.filter(
          (p) => p.parent_id == null || !items.some((x) => x.id === p.parent_id)
        );
        return (
          <div key={group} className="mb-lg">
            <GroupHeader
              group={group}
              open={open}
              running={active}
              total={services.length}
              onToggle={() => toggle(group)}
              onStartGroup={onStartGroup}
              onStopGroup={onStopGroup}
            />
            {open && (
              <div className="space-y-4 ml-1 pl-4 border-l border-outline-variant">
                {roots.map((root) => {
                  if (root.kind === "workspace") {
                    return (
                      <WorkspaceNode
                        key={root.id}
                        project={root}
                        projectsById={byId}
                        health={health}
                        resourceStats={resourceStats}
                        busyPorts={busyPorts}
                        handlers={handlers}
                      />
                    );
                  }
                  const s = resourceStats?.processes?.[root.id];
                  return (
                    <ProjectRow
                      key={root.id}
                      project={root}
                      health={health[root.id]}
                      cpu={s?.cpu}
                      mem={s?.memory}
                      conflict={hasConflict(root, busyPorts)}
                      onStart={onStart}
                      onStop={onStop}
                      onRestart={onRestart}
                      onInstallDeps={onInstallDeps}
                      onSetEntryFile={onSetEntryFile}
                    />
                  );
                })}
                {items.length === 0 && (
                  <div className="px-md py-3 text-on-surface-variant font-body-sm text-body-sm">No projects</div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
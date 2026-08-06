import { useMemo, useState } from "react";
import type { Project, HealthStatus } from "../../types";
import type { SortKey } from "../ui/searchOptions";
import GroupHeader from "./GroupHeader";
import ProjectRow from "./ProjectRow";

interface ProjectTreeProps {
  projects: Project[];
  health?: Record<string, HealthStatus>;
  sortKey?: SortKey;
  sortDir?: "asc" | "desc";
  onStart: (name: string) => Promise<void>;
  onStop: (name: string) => Promise<void>;
  onRestart: (name: string) => Promise<void>;
  onInstallDeps: (name: string) => Promise<void>;
  onStartGroup: (group: string) => Promise<void>;
  onStopGroup: (group: string) => Promise<void>;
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
      return items.some((p) => p.status === "running") ? "running" : "stopped";
  }
}

function compareValues(a: string | number, b: string | number): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b));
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
  onStartGroup,
  onStopGroup,
}: ProjectTreeProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const groups = useMemo(() => {
    const map = new Map<string, Project[]>();
    for (const p of projects) {
      if (!map.has(p.group)) map.set(p.group, []);
      map.get(p.group)!.push(p);
    }
    const entries = [...map.entries()];
    if (sortKey) {
      const dir = sortDir === "asc" ? 1 : -1;
      entries.sort((a, b) => compareValues(groupValue(sortKey, a[0], a[1]), groupValue(sortKey, b[0], b[1])) * dir);
    } else {
      entries.sort((a, b) => a[0].localeCompare(b[0]));
    }
    return entries;
  }, [projects, sortKey, sortDir]);

  const isOpen = (group: string) => expanded[group] ?? true;
  const toggle = (group: string) => setExpanded((e) => ({ ...e, [group]: !(e[group] ?? true) }));

  return (
    <div className="flex flex-col gap-5">
      {groups.map(([group, items]) => {
        const running = items.filter((p) => p.status === "running").length;
        const open = isOpen(group);
        return (
          <div key={group} className="bg-surface-container-low border border-outline-variant rounded-xl overflow-hidden">
            <GroupHeader
              group={group}
              open={open}
              running={running}
              total={items.length}
              onToggle={() => toggle(group)}
              onStartGroup={onStartGroup}
              onStopGroup={onStopGroup}
            />
            {open && (
              <ul className="py-1">
                {items.map((p) => (
                  <ProjectRow
                    key={p.name}
                    project={p}
                    health={health[p.name]}
                    onStart={onStart}
                    onStop={onStop}
                    onRestart={onRestart}
                    onInstallDeps={onInstallDeps}
                  />
                ))}
                {items.length === 0 && (
                  <li className="px-lg py-3 text-on-surface-variant font-body-sm text-body-sm">No projects</li>
                )}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
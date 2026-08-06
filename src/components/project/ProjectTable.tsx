import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { invoke } from "@tauri-apps/api/core";
import type { Project, HealthStatus } from "../../types";
import Button from "../ui/Button";
import {
  Folder,
  Play,
  Square,
  RefreshCw,
  ExternalLink,
  Download,
} from "../ui/icons";

interface ProjectTableProps {
  projects: Project[];
  health?: Record<string, HealthStatus>;
  onStart: (name: string) => Promise<void>;
  onStop: (name: string) => Promise<void>;
  onRestart: (name: string) => Promise<void>;
  onInstallDeps: (name: string) => Promise<void>;
  onStartGroup: (group: string) => Promise<void>;
  onStopGroup: (group: string) => Promise<void>;
}

export default function ProjectTable({
  projects,
  health = {},
  onStart,
  onStop,
  onRestart,
  onInstallDeps,
  onStartGroup,
  onStopGroup,
}: ProjectTableProps) {
  const navigate = useNavigate();

  const groups = useMemo(() => {
    const map = new Map<string, Project[]>();
    for (const p of projects) {
      if (!map.has(p.group)) map.set(p.group, []);
      map.get(p.group)!.push(p);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [projects]);

  const statusBadge = (p: Project) => {
    if (p.status !== "running") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border bg-surface-variant text-on-surface-variant border-outline-variant font-label-caps text-[10px] uppercase font-bold">
          <span className="w-1.5 h-1.5 rounded-full bg-on-surface-variant" />
          Stopped
        </span>
      );
    }
    const h = health[p.name];
    if (h === "ready") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border bg-tertiary-container/20 text-tertiary border-tertiary/30 font-label-caps text-[10px] uppercase font-bold">
          <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />
          Ready
        </span>
      );
    }
    if (h === "starting") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border bg-amber-500/10 text-amber-400 border-amber-500/30 font-label-caps text-[10px] uppercase font-bold">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 status-pulse" />
          Starting
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border bg-primary-container/20 text-primary border-primary/30 font-label-caps text-[10px] uppercase font-bold">
        <span className="w-1.5 h-1.5 rounded-full bg-primary status-pulse" />
        Running
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-gutter">
      {groups.map(([group, items]) => {
        const running = items.filter((p) => p.status === "running").length;
        const stopped = items.length - running;
        return (
          <div key={group} className="bg-surface-container-low border border-outline-variant rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-lg py-sm bg-surface-container border-b border-outline-variant">
              <div className="flex items-center gap-md">
                <Folder className="text-primary w-[18px] h-[18px]" />
                <span className="font-headline-md text-headline-md text-on-surface">{group}</span>
                <span className="font-code-sm text-code-sm text-on-surface-variant">
                  {running > 0 ? (
                    <>
                      <span className="text-tertiary">{running}</span>/{items.length} running
                    </>
                  ) : (
                    `${items.length} projects`
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {stopped > 0 && (
                  <Button variant="secondary" icon={Play} onClick={() => onStartGroup(group)}>
                    {/* Start */}
                  </Button>
                )}
                {running > 0 && (
                  <Button variant="outline" icon={Square} onClick={() => onStopGroup(group)}>
                    {/* Stop */}
                  </Button>
                )}
              </div>
            </div>
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-outline-variant/50 text-on-surface-variant font-label-caps text-label-caps uppercase">
                  <th className="px-lg py-2 font-bold">Project</th>
                  <th className="px-lg py-2 font-bold">Framework</th>
                  <th className="px-lg py-2 font-bold">Port</th>
                  <th className="px-lg py-2 font-bold">Status</th>
                  <th className="px-lg py-2 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((p) => {
                  const isRunning = p.status === "running";
                  const ready = health[p.name] === "ready";
                  return (
                    <tr
                      key={p.name}
                      onClick={() => navigate(`/project/${encodeURIComponent(p.name)}`)}
                      className="border-b border-outline-variant/30 last:border-0 hover:bg-surface-container cursor-pointer transition-colors"
                    >
                      <td className="px-lg py-3">
                        <span className="font-body-md text-body-md text-on-surface font-medium">{p.name}</span>
                      </td>
                      <td className="px-lg py-3">
                        <span className="bg-surface-container-highest text-on-surface-variant font-label-caps text-label-caps px-sm py-[2px] rounded uppercase border border-outline-variant">
                          {p.framework}
                        </span>
                      </td>
                      <td className="px-lg py-3 font-code-sm text-code-sm">
                        {p.port ? (
                          <span className="text-primary font-bold">{p.port}</span>
                        ) : (
                          <span className="text-on-surface-variant">Auto</span>
                        )}
                      </td>
                      <td className="px-lg py-3">{statusBadge(p)}</td>
                      <td className="px-lg py-3">
                        <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                          {isRunning ? (
                            <>
                              <Button variant="ghost" icon={RefreshCw} title="Restart" onClick={() => onRestart(p.name)} />
                              <Button variant="outline" icon={Square} onClick={() => onStop(p.name)}>
                                Stop
                              </Button>
                              <Button
                                variant="primary"
                                icon={ExternalLink}
                                disabled={!ready}
                                onClick={() => p.port && invoke("open_url", { url: `http://localhost:${p.port}` })}
                              >
                                Open
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button
                                variant="secondary"
                                icon={Play}
                                onClick={() => onStart(p.name)}
                              >
                                {/* Start */}
                              </Button>
                              <Button
                                variant="ghost"
                                icon={Download}
                                title="Install dependencies"
                                onClick={() => onInstallDeps(p.name)}
                              >
                                {/* Deps */}
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}

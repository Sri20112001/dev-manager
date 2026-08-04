import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Project, HealthStatus } from "../types";
import Button from "./Button";

interface ProjectTreeProps {
  projects: Project[];
  health?: Record<string, HealthStatus>;
  onStart: (name: string) => Promise<void>;
  onStop: (name: string) => Promise<void>;
  onRestart: (name: string) => Promise<void>;
  onInstallDeps: (name: string) => Promise<void>;
  onStartGroup: (group: string) => Promise<void>;
  onStopGroup: (group: string) => Promise<void>;
}

function statusBadge(p: Project, h: HealthStatus | undefined) {
  if (p.status !== "running") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border bg-surface-variant text-on-surface-variant border-outline-variant font-label-caps text-[10px] uppercase font-bold">
        <span className="w-1.5 h-1.5 rounded-full bg-on-surface-variant" />
        Stopped
      </span>
    );
  }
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
}

export default function ProjectTree({
  projects,
  health = {},
  onStart,
  onStop,
  onRestart,
  onInstallDeps,
  onStartGroup,
  onStopGroup,
}: ProjectTreeProps) {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const groups = useMemo(() => {
    const map = new Map<string, Project[]>();
    for (const p of projects) {
      if (!map.has(p.group)) map.set(p.group, []);
      map.get(p.group)!.push(p);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [projects]);

  const isOpen = (group: string) => expanded[group] ?? true;
  const toggle = (group: string) => setExpanded((e) => ({ ...e, [group]: !(e[group] ?? true) }));

  return (
    <div className="flex flex-col gap-2">
      {groups.map(([group, items]) => {
        const running = items.filter((p) => p.status === "running").length;
        const stopped = items.length - running;
        const open = isOpen(group);
        return (
          <div key={group} className="bg-surface-container-low border border-outline-variant rounded-xl overflow-hidden">
            <div
              className="flex items-center justify-between px-lg py-sm bg-surface-container border-b border-outline-variant cursor-pointer select-none"
              onClick={() => toggle(group)}
            >
              <div className="flex items-center gap-md">
                <span
                  className={`material-symbols-outlined text-primary text-lg transition-transform duration-150 ${
                    open ? "rotate-90" : ""
                  }`}
                >
                  chevron_right
                </span>
                <span
                  className={`material-symbols-outlined text-lg ${
                    open ? "text-primary" : "text-on-surface-variant"
                  }`}
                >
                  folder_open
                </span>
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
              <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                {stopped > 0 && (
                  <Button variant="secondary" icon="play_arrow" onClick={() => onStartGroup(group)}>
                    {/* Start */}
                  </Button>
                )}
                {running > 0 && (
                  <Button variant="outline" icon="stop" onClick={() => onStopGroup(group)}>
                    {/* Stop */}
                  </Button>
                )}
              </div>
            </div>

            {!open && (
              <ul className="py-1">
                {items.map((p) => {
                  const isRunning = p.status === "running";
                  const ready = health[p.name] === "ready";
                  return (
                    <li
                      key={p.name}
                      onClick={() => navigate(`/project/${encodeURIComponent(p.name)}`)}
                      className="flex items-center gap-md px-lg py-2.5 border-b border-outline-variant/30 last:border-0 hover:bg-surface-container cursor-pointer transition-colors"
                    >
                      <span className="w-px self-stretch bg-outline-variant/60 mx-1" />
                      <span className="material-symbols-outlined text-lg text-on-surface-variant shrink-0">
                        code
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-body-md text-body-md text-on-surface font-medium truncate">{p.name}</p>
                        <p className="font-label-caps text-label-caps text-on-surface-variant uppercase truncate">
                          {p.framework} · <span className="font-code-sm lowercase">{p.path}</span>
                        </p>
                      </div>
                      <span className="font-code-sm text-code-sm shrink-0">
                        {p.port ? (
                          <span className="text-primary font-bold">{p.port}</span>
                        ) : (
                          <span className="text-on-surface-variant">Auto</span>
                        )}
                      </span>
                      <span className="shrink-0">{statusBadge(p, health[p.name])}</span>
                      <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                        {isRunning ? (
                          <>
                            <Button variant="ghost" icon="refresh" title="Restart" onClick={() => onRestart(p.name)} />
                            <Button variant="outline" icon="stop" onClick={() => onStop(p.name)}>
                              Stop
                            </Button>
                            <Button
                              variant="primary"
                              icon="open_in_new"
                              disabled={!ready}
                              onClick={() => p.port && window.open(`http://localhost:${p.port}`, "_blank")}
                            >
                              Open
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button variant="secondary" icon="play_arrow" onClick={() => onStart(p.name)}>
                              {/* Start */}
                            </Button>
                            <Button
                              variant="ghost"
                              icon="download"
                              title="Install dependencies"
                              onClick={() => onInstallDeps(p.name)}
                            >
                              {/* Deps */}
                            </Button>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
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
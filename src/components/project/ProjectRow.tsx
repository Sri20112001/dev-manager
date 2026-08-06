import { memo } from "react";
import { useNavigate } from "react-router-dom";
import { invoke } from "@tauri-apps/api/core";
import type { Project, HealthStatus } from "../../types";
import Button from "../ui/Button";
import FrameworkIcon from "../ui/FrameworkIcon";
import StatusBadge from "./StatusBadge";
import { RefreshCw, Square, ExternalLink, Play, Download } from "../ui/icons";

interface ProjectRowProps {
  project: Project;
  health?: HealthStatus;
  onStart: (name: string) => Promise<void>;
  onStop: (name: string) => Promise<void>;
  onRestart: (name: string) => Promise<void>;
  onInstallDeps: (name: string) => Promise<void>;
}

const ProjectRow = memo(function ProjectRow({
  project,
  health,
  onStart,
  onStop,
  onRestart,
  onInstallDeps,
}: ProjectRowProps) {
  const navigate = useNavigate();
  const isRunning = project.status === "running";
  const ready = health === "ready";

  return (
    <li
      onClick={() => navigate(`/project/${encodeURIComponent(project.name)}`)}
      className="flex items-center gap-md flex-wrap px-lg py-2.5 border-b border-outline-variant/30 last:border-0 hover:bg-surface-container cursor-pointer transition-colors"
    >
      <span className="w-px self-stretch bg-outline-variant/60 mx-1" />
      <FrameworkIcon project={project} className="size-5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-body-md text-body-md text-on-surface font-medium truncate">{project.name}</p>
        <p className="font-label-caps text-label-caps text-on-surface-variant uppercase truncate">
          {project.framework} · <span className="font-code-sm lowercase">{project.path}</span>
        </p>
      </div>
      <span className="font-code-sm text-code-sm shrink-0">
        {project.port ? (
          <span className="text-primary font-bold">{project.port}</span>
        ) : (
          <span className="text-on-surface-variant">Auto</span>
        )}
      </span>
      <StatusBadge project={project} health={health} />
      <div className="flex items-center gap-2 shrink-0 ml-auto" onClick={(e) => e.stopPropagation()}>
        {isRunning ? (
          <>
            <Button variant="ghost" icon={RefreshCw} title="Restart" onClick={() => onRestart(project.name)} />
            <Button variant="outline" icon={Square} className="hidden sm:inline-flex" onClick={() => onStop(project.name)}>
              Stop
            </Button>
            <Button
              variant="primary"
              icon={ExternalLink}
              disabled={!ready}
              className="hidden sm:inline-flex"
              onClick={() => project.port && invoke("open_url", { url: `http://localhost:${project.port}` })}
            >
              Open
            </Button>
            <Button variant="outline" icon={Square} className="sm:hidden" title="Stop" onClick={() => onStop(project.name)} />
            <Button
              variant="primary"
              icon={ExternalLink}
              className="sm:hidden"
              title="Open"
              disabled={!ready}
              onClick={() => project.port && invoke("open_url", { url: `http://localhost:${project.port}` })}
            />
          </>
        ) : (
          <>
            <Button variant="secondary" icon={Play} title="Start" onClick={() => onStart(project.name)} />
            <Button
              variant="ghost"
              icon={Download}
              title="Install dependencies"
              onClick={() => onInstallDeps(project.name)}
            />
          </>
        )}
      </div>
    </li>
  );
});

export default ProjectRow;

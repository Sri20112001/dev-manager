import { formatUptime } from "../../utils/format";
import type { Project } from "../../types";
import PageHeader from "../ui/PageHeader";
import { ArrowLeft, RefreshCw, Square, ExternalLink, Play, Download } from "../ui/icons";

interface ProjectDetailHeaderProps {
  project: Project;
  isRunning: boolean;
  uptime: number | null;
  installing: boolean;
  onBack: () => void;
  onStart: () => void;
  onStop: () => void;
  onRestart: () => void;
  onInstallDeps: () => void;
  onLaunch: () => void;
}

export default function ProjectDetailHeader({
  project,
  isRunning,
  uptime,
  installing,
  onBack,
  onStart,
  onStop,
  onRestart,
  onInstallDeps,
  onLaunch,
}: ProjectDetailHeaderProps) {
  const state = isRunning ? (uptime != null ? `running ${formatUptime(uptime)}` : "running") : "stopped";
  return (
    <PageHeader title={project.name} subtitle={`${project.framework}, ${state}, ${project.path}`}>
      <button type="button" className="btn" onClick={onBack}>
        <ArrowLeft className="w-3.5 h-3.5" />
        Back
      </button>
      {isRunning ? (
        <>
          <button type="button" className="btn" onClick={onRestart}>
            <RefreshCw className="w-3.5 h-3.5" />
            Restart
          </button>
          <button type="button" className="btn text-error" onClick={onStop}>
            <Square className="w-3.5 h-3.5" />
            Stop
          </button>
          <button type="button" className="btn btn-primary" disabled={!project.port} onClick={onLaunch}>
            <ExternalLink className="w-3.5 h-3.5" />
            Open in browser
          </button>
        </>
      ) : (
        <>
          <button type="button" className="btn" disabled={installing} onClick={onInstallDeps}>
            <Download className="w-3.5 h-3.5" />
            {installing ? "Installing..." : "Install dependencies"}
          </button>
          <button type="button" className="btn btn-primary" onClick={onStart}>
            <Play className="w-3.5 h-3.5" />
            Start
          </button>
        </>
      )}
    </PageHeader>
  );
}

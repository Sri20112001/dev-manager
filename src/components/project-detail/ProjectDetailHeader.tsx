import type { Project } from "../../types";
import Button from "../ui/Button";
import Badge from "../ui/Badge";
import { formatUptime } from "../../utils/format";
import { ArrowLeft, Rocket, RefreshCw, Square, ExternalLink, Play, Download, Bell, BellOff } from "../ui/icons";

interface ProjectDetailHeaderProps {
  project: Project;
  isRunning: boolean;
  uptime: number | null;
  installing: boolean;
  autoStart: boolean;
  notify: boolean;
  onBack: () => void;
  onStart: () => void;
  onStop: () => void;
  onRestart: () => void;
  onInstallDeps: () => void;
  onToggleAutoStart: () => void;
  onToggleNotify: () => void;
  onLaunch: () => void;
}

export default function ProjectDetailHeader({
  project,
  isRunning,
  uptime,
  installing,
  autoStart,
  notify,
  onBack,
  onStart,
  onStop,
  onRestart,
  onInstallDeps,
  onToggleAutoStart,
  onToggleNotify,
  onLaunch,
}: ProjectDetailHeaderProps) {
  return (
    <div className="relative overflow-hidden rounded-2xl border bg-surface-container-low shadow-sm">
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${
          isRunning
            ? "bg-gradient-to-br from-primary/15 via-transparent to-transparent"
            : "bg-gradient-to-br from-surface-container-high via-transparent to-transparent"
        }`}
      />
      <div className="relative flex flex-col gap-4 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={onBack}
              className="w-10 h-10 rounded-xl flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container-high border border-transparent hover:border-outline-variant transition-all"
              aria-label="Go Back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            {/* <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center border transition-colors duration-300 ${
                isRunning
                  ? "bg-primary-container/30 border-primary/40 text-primary"
                  : "bg-surface-container border-outline-variant text-on-surface-variant"
              }`}
            >
              <ProjectIcon className="w-7 h-7" />
            </div> */}
            <div>
              <h1 className="font-headline-md text-headline-md font-bold text-on-surface tracking-tight">
                {project.name}
              </h1>
              <div className="flex items-center gap-2 mt-1">
                <Badge tone="primary">{project.framework}</Badge>
                {isRunning ? (
                  <Badge tone="success" dot>
                    {uptime != null ? `Running · ${formatUptime(uptime)}` : "Running"}
                  </Badge>
                ) : (
                  <Badge tone="neutral" dot>
                    Stopped
                  </Badge>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-end sm:self-center">
            <Button
              variant="ghost"
              icon={notify ? Bell : BellOff}
              onClick={onToggleNotify}
              title={notify ? "Notifications on" : "Notifications muted"}
              className={notify ? "text-tertiary" : "text-on-surface-variant"}
            >
              {notify ? "Notify On" : "Muted"}
            </Button>
            <Button
              variant="ghost"
              icon={Rocket}
              onClick={onToggleAutoStart}
              className={autoStart ? "text-tertiary" : ""}
            >
              Auto-start {autoStart ? "On" : "Off"}
            </Button>
            {isRunning ? (
              <>
                <Button variant="outline" icon={RefreshCw} onClick={onRestart}>
                  Restart
                </Button>
                <Button variant="danger" icon={Square} onClick={onStop}>
                  Stop Server
                </Button>
                <Button
                  variant="primary"
                  icon={ExternalLink}
                  disabled={!project.port}
                  onClick={onLaunch}
                >
                  Launch Local
                </Button>
              </>
            ) : (
              <>
                <Button variant="secondary" icon={Play} onClick={onStart}>
                  Start Development Server
                </Button>
                <Button variant="outline" icon={Download} onClick={onInstallDeps} disabled={installing}>
                  {installing ? "Installing..." : "Install Deps"}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
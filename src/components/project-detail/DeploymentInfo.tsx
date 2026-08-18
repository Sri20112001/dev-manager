import type { Project } from "../../types";
import Button from "../ui/Button";
import InfoTile from "./InfoTile";
import { formatUptime } from "../../utils/format";
import {
  Rocket,
  Braces,
  Folder,
  Link,
  PlayCircle,
  Timer,
  Database,
  Terminal,
} from "../ui/icons";

interface DeploymentInfoProps {
  project: Project;
  isRunning: boolean;
  onOpenExplorer: () => void;
  onOpenVSCode: () => void;
}

export default function DeploymentInfo({
  project,
  isRunning,
  onOpenExplorer,
  onOpenVSCode,
}: DeploymentInfoProps) {
  const processPid = project.pid?.toString() ?? "—";
  const uptimeDisplay =
    project.uptime_seconds != null ? formatUptime(project.uptime_seconds) : "—";
  const portDisplay = project.port
    ? `:${project.port}`
    : project.service_type === "web_server"
      ? "Auto Assign"
      : "—";

  return (
    <section
      aria-label="Deployment Information"
      className="relative overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-low/80 p-6 backdrop-blur-md shadow-sm transition-all duration-300 hover:border-outline-variant/70 flex flex-col"
    >
      {/* Decorative ambient background accent */}
      <div className="pointer-events-none absolute -right-16 -top-16 h-32 w-32 rounded-full bg-primary/10 blur-3xl" />

      {/* Header Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div
            aria-hidden="true"
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shadow-inner border border-primary/20"
          >
            <Rocket className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="font-label-caps text-sm font-bold tracking-wider text-on-surface">
                Deployment Info
              </h3>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${
                  isRunning
                    ? "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20"
                    : "bg-surface-variant text-on-surface-variant/80 border border-outline-variant/30"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isRunning
                      ? "bg-emerald-500 animate-pulse"
                      : "bg-on-surface-variant/50"
                  }`}
                />
                {isRunning ? "Online" : "Offline"}
              </span>
            </div>
            <p className="font-body-sm text-xs text-on-surface-variant/80">
              Runtime metrics and system configurations
            </p>
          </div>
        </div>

        {/* Header Action */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            icon={Braces}
            onClick={onOpenVSCode}
            className="hover:border-primary/40 hover:bg-primary/5 transition-colors"
          >
            VS Code
          </Button>
        </div>
      </div>

      {/* Main Metadata Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 ">
        {isRunning && (
          <InfoTile
            icon={Timer}
            label="Uptime"
            value={uptimeDisplay}
            highlight={isRunning}
          />
        )}

        <InfoTile
          icon={Folder}
          label="Directory"
          value={project.path}
          isCode
          clickable
          onClick={onOpenExplorer}
        />
        <InfoTile
          icon={Link}
          label="Local Port"
          value={portDisplay}
          isCode
          highlight={Boolean(project.port)}
        />
        <InfoTile
          icon={PlayCircle}
          label="Active Script"
          value={project.dev_script}
          isCode
        />
        <InfoTile
          icon={Terminal}
          label="Run Command"
          value={project.run_command}
          isCode
          highlight={Boolean(project.run_command)}
        />
        {!isRunning && (
          <InfoTile
            icon={Database}
            label="Process PID"
            value={processPid}
            isCode
          />
        )}
      </div>
    </section>
  );
}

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
  Gauge,
  Database,
} from "../ui/icons";

interface DeploymentInfoProps {
  project: Project;
  isRunning: boolean;
  cpu: string | null;
  onOpenExplorer: () => void;
  onOpenVSCode: () => void;
}

export default function DeploymentInfo({
  project,
  isRunning,
  cpu,
  onOpenExplorer,
  onOpenVSCode,
}: DeploymentInfoProps) {
  const processPid = project.pid?.toString() ?? "—";
  const uptimeDisplay =
    project.uptime_seconds != null ? formatUptime(project.uptime_seconds) : "—";
  const portDisplay = project.port ? `:${project.port}` : "Auto Assign";

  return (
    <section 
      aria-label="Deployment Information"
      className="bg-surface-container-low border-outline-variant flex flex-col gap-4 rounded-2xl border p-5 shadow-sm"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div 
            aria-hidden="true"
            className="bg-primary-container/20 text-primary flex h-10 w-10 items-center justify-center rounded-xl"
          >
            <Rocket className="h-[22px] w-[22px]" />
          </div>
          <div>
            <h3 className="font-label-caps text-label-caps text-on-surface font-bold tracking-wider">
              Deployment Info
            </h3>
            <p className="font-body-sm text-on-surface-variant text-[11px]">
              Runtime metadata for this project
            </p>
          </div>
        </div>

        {/* <div className="flex items-center gap-2">
          <Button variant="outline" icon={FolderOpen} onClick={onOpenExplorer}>
            Explorer
          </Button>
        </div> */}

        <Button variant="outline" icon={Braces} onClick={onOpenVSCode}>
            VS Code
          </Button>
      </div>

      {/* Info Tiles Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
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

        {isRunning ? (
          <InfoTile
            icon={Timer}
            label="Uptime"
            value={uptimeDisplay}
            highlight
          />
        ) : (
          <InfoTile
            icon={Database}
            label="Process PID"
            value={processPid}
            isCode
          />
        )}

        {isRunning && cpu && (
          <InfoTile
            icon={Gauge}
            label="CPU"
            value={cpu}
            isCode
            highlight
          />
        )}
      </div>
    </section>
  );
}
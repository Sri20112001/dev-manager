import type { HealthStatus, Project } from "../../types";
import { useProjectsStore } from "../../context/ProjectsContext";
import ProjectTile, { type TileHandlers } from "./ProjectTile";

interface ProjectGridProps extends TileHandlers {
  projects: Project[];
  health?: Record<string, HealthStatus>;
  /** Ports held by a running project, for flagging clashes. */
  busyPorts: Set<number>;
}

export default function ProjectGrid({ projects, health, busyPorts, ...handlers }: ProjectGridProps) {
  const resourceStats = useProjectsStore((s) => s.resourceStats);
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-2.5">
      {projects.map((p) => (
        <ProjectTile
          key={p.id}
          project={p}
          health={health?.[p.id]}
          mem={resourceStats?.processes[p.id]?.memory}
          conflict={p.status !== "running" && p.port != null && busyPorts.has(p.port)}
          {...handlers}
        />
      ))}
    </div>
  );
}

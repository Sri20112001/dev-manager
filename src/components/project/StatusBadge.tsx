import type { Project, HealthStatus } from "../../types";

type Status = "stopped" | "ready" | "starting" | "running";

const STATUS_STYLES: Record<Status, { wrap: string; dot: string; pulse: boolean; label: string }> = {
  stopped: {
    wrap: "border bg-surface-variant text-on-surface-variant border-outline-variant",
    dot: "bg-on-surface-variant",
    pulse: false,
    label: "Stopped",
  },
  ready: {
    wrap: "border bg-tertiary-container/20 text-tertiary border-tertiary/30",
    dot: "bg-tertiary",
    pulse: false,
    label: "Ready",
  },
  starting: {
    wrap: "border bg-amber-500/10 text-amber-400 border-amber-500/30",
    dot: "bg-amber-400",
    pulse: true,
    label: "Starting",
  },
  running: {
    wrap: "border bg-primary-container/20 text-primary border-primary/30",
    dot: "bg-primary",
    pulse: true,
    label: "Running",
  },
};

export default function StatusBadge({ project, health }: { project: Project; health: HealthStatus | undefined }) {
  const status: Status =
    project.status !== "running"
      ? "stopped"
      : health === "ready"
        ? "ready"
        : health === "starting"
          ? "starting"
          : "running";
  const s = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border font-label-caps text-[10px] uppercase font-bold ${s.wrap}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}${s.pulse ? " status-pulse" : ""}`} />
      {s.label}
    </span>
  );
}

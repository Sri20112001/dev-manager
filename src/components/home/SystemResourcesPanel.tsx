import Badge from "../ui/Badge";
import Meter from "./Meter";
import Panel from "./Panel";
import { HeartPulse } from "../ui/icons";

export default function SystemResourcesPanel({
  loading,
  cpuPercent,
  memPercent,
  usedMemGb,
  totalMemGb,
}: {
  loading: boolean;
  cpuPercent: number;
  memPercent: number;
  usedMemGb: string;
  totalMemGb: string;
}) {
  return (
    <Panel
      icon={HeartPulse}
      title="System Resources"
      action={<Badge tone={cpuPercent > 80 ? "warn" : "success"} dot>Live</Badge>}
    >
      {loading ? (
        <div className="h-24 bg-surface-container-high rounded-lg animate-pulse" />
      ) : (
        <div className="flex flex-col gap-lg">
          <Meter label="CPU Usage" value={cpuPercent} display={`${cpuPercent.toFixed(1)}%`} />
          <Meter label="Memory Usage" value={memPercent} display={`${usedMemGb} / ${totalMemGb} GB`} />
        </div>
      )}
    </Panel>
  );
}

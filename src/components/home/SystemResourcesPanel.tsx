import Badge from "../ui/Badge";
import Meter from "./Meter";
import Panel from "./Panel";
import { HeartPulse, Cpu } from "../ui/icons";

export default function SystemResourcesPanel({
  loading,
  cpuPercent,
  memPercent,
  usedMemGb,
  totalMemGb,
  gpuPercent,
  gpuMem,
  gpuVendor,
}: {
  loading: boolean;
  cpuPercent: number;
  memPercent: number;
  usedMemGb: string;
  totalMemGb: string;
  gpuPercent: number | null;
  gpuMem: string | null;
  gpuVendor: string | null;
}) {
  const gpuAvailable = gpuPercent != null;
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
          {gpuAvailable ? (
            <Meter
              label={`GPU Usage · ${gpuVendor ?? "GPU"}`}
              value={gpuPercent}
              display={gpuMem ? `${gpuPercent.toFixed(1)}% · ${gpuMem}` : `${gpuPercent.toFixed(1)}%`}
            />
          ) : (
            <div className="flex items-center gap-2 text-on-surface-variant font-body-sm">
              <Cpu className="w-4 h-4" />
              <span>No GPU detected</span>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

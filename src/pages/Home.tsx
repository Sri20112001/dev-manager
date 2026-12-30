import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { invoke } from "@tauri-apps/api/core";
import { useProjects } from "../context/ProjectsContext";
import PageHeader from "../components/ui/PageHeader";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import { useToast } from "../components/ui/Toast";
import { formatMemory, formatRelativeTime } from "../utils/format";
import { Play, RefreshCw, Square } from "../components/ui/icons";
import type { AppSettings, Project } from "../types";

function Meter({ label, value, percent }: { label: string; value: string; percent: number }) {
  return (
    <div className="mt-2.5 text-[13px]">
      <div className="flex justify-between gap-2">
        <span>{label}</span>
        <span className="text-on-surface-variant">{value}</span>
      </div>
      <div className="mt-1.5 h-1.5 rounded-full bg-surface-container overflow-hidden">
        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
      </div>
    </div>
  );
}

export default function Home() {
  const { projects: all, loading, health, resourceStats, startProject, stopProject, restartProject, startAll, stopAll } =
    useProjects();
  const { toast } = useToast();
  const [sequences, setSequences] = useState<Record<string, string[]>>({});
  const [confirmStop, setConfirmStop] = useState(false);

  useEffect(() => {
    invoke<AppSettings>("get_settings")
      .then((s) => setSequences(s.sequences ?? {}))
      .catch(() => undefined);
  }, []);

  // Workspaces only group services, so counting them would make the totals disagree.
  const services = useMemo(() => all.filter((p) => p.kind === "service"), [all]);
  const running = services.filter((p) => p.status === "running");
  const busy = new Set(running.map((p) => p.port).filter((p) => p != null));
  const blocked = services.filter((p) => p.status !== "running" && p.port != null && busy.has(p.port));
  const recent = services
    .filter((p) => p.status !== "running" && p.last_run != null)
    .sort((a, b) => (b.last_run ?? 0) - (a.last_run ?? 0))
    .slice(0, 5);

  const gpu = resourceStats?.gpu;
  const totalMem = resourceStats?.total_memory ?? 0;
  const usedMem = resourceStats?.used_memory ?? 0;

  const run = async (action: Promise<boolean>, failure: string) => {
    if (!(await action)) toast("error", failure);
  };

  const runSequence = async (name: string) => {
    try {
      await invoke("run_sequence", { name });
      toast("info", `Starting sequence "${name}"...`);
    } catch (err) {
      toast("error", `Failed to run sequence: ${err}`);
    }
  };

  const link = (p: Project) => (
    <Link to={`/project/${encodeURIComponent(p.id)}`} className="min-w-0 flex-1 truncate rounded">
      <span className="font-semibold">{p.name}</span> <span className="text-on-surface-variant">{p.framework}</span>
    </Link>
  );
  const row = "flex items-center gap-3 min-h-[44px] border-t border-outline-variant text-[13px]";

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Home" subtitle={`${running.length} of ${services.length} projects running`}>
        <button type="button" className="btn" disabled={running.length === 0} onClick={() => setConfirmStop(true)}>
          <Square className="w-3.5 h-3.5" />
          Stop all
        </button>
        <button type="button" className="btn btn-primary" onClick={() => run(startAll(), "Failed to start all projects")}>
          <Play className="w-3.5 h-3.5" />
          Start all
        </button>
      </PageHeader>

      {blocked.length > 0 && (
        <section className="panel">
          <h2 className="text-[13.5px] font-semibold mb-1">Needs attention</h2>
          {blocked.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-1 text-[13px]">
              <span>
                <b className="text-error">{p.name}</b> can't start while port {p.port} is taken.
              </span>
              <Link to={`/project/${encodeURIComponent(p.id)}`} className="btn">
                Change port
              </Link>
            </div>
          ))}
        </section>
      )}

      <div className="flex flex-wrap items-start gap-3">
        <div className="flex flex-col gap-3 flex-[999_1_460px] min-w-0">
          <section className="panel">
            <h2 className="text-[13.5px] font-semibold mb-2">Running</h2>
            {running.length === 0 && (
              <p className="border-t border-outline-variant pt-3 text-[13px] text-on-surface-variant">
                {loading ? "Scanning projects..." : "Nothing is running."}
              </p>
            )}
            {running.map((p) => (
              <div key={p.id} className={row}>
                <span className={`w-2 h-2 shrink-0 rounded-full ${health[p.id] === "starting" ? "bg-amber-500" : "bg-tertiary"}`} />
                {link(p)}
                <span className="font-code-sm text-[12px]">{p.port ?? "no port"}</span>
                <span className={`w-16 ${health[p.id] === "starting" ? "text-amber-600 dark:text-amber-400" : "text-tertiary"}`}>
                  {health[p.id] === "starting" ? "Starting" : "Running"}
                </span>
                <button type="button" className="icon-btn" aria-label={`Restart ${p.name}`} title="Restart" onClick={() => run(restartProject(p.id), `Failed to restart ${p.name}`)}>
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
                <button type="button" className="icon-btn" aria-label={`Stop ${p.name}`} title="Stop" onClick={() => run(stopProject(p.id), `Failed to stop ${p.name}`)}>
                  <Square className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </section>

          {recent.length > 0 && (
            <section className="panel">
              <h2 className="text-[13.5px] font-semibold mb-2">Recently run</h2>
              {recent.map((p) => (
                <div key={p.id} className={row}>
                  {link(p)}
                  <span className="text-on-surface-variant">{formatRelativeTime(p.last_run!)}</span>
                  <button type="button" className="icon-btn" aria-label={`Start ${p.name}`} title="Start" onClick={() => run(startProject(p.id), `Failed to start ${p.name}`)}>
                    <Play className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </section>
          )}
        </div>

        <div className="flex flex-col gap-3 flex-[1_1_240px]">
          <section className="panel">
            <h2 className="text-[13.5px] font-semibold">This computer</h2>
            <Meter label="CPU" value={`${(resourceStats?.system_cpu ?? 0).toFixed(0)}%`} percent={resourceStats?.system_cpu ?? 0} />
            <Meter
              label="Memory"
              value={`${formatMemory(usedMem)} of ${formatMemory(totalMem)}`}
              percent={totalMem > 0 ? (usedMem / totalMem) * 100 : 0}
            />
            {gpu?.available && (
              <>
                <Meter label={`GPU (${gpu.vendor})`} value={`${gpu.utilization.toFixed(0)}%`} percent={gpu.utilization} />
                {gpu.memory_total_bytes > 0 && (
                  <Meter
                    label="GPU memory"
                    value={`${formatMemory(gpu.memory_used_bytes)} of ${formatMemory(gpu.memory_total_bytes)}`}
                    percent={(gpu.memory_used_bytes / gpu.memory_total_bytes) * 100}
                  />
                )}
              </>
            )}
          </section>

          {Object.keys(sequences).length > 0 && (
            <section className="panel flex flex-col gap-2">
              <h2 className="text-[13.5px] font-semibold">Sequences</h2>
              {Object.keys(sequences).map((name) => (
                <button key={name} type="button" className="btn !justify-start" onClick={() => runSequence(name)}>
                  <Play className="w-3.5 h-3.5" />
                  <span className="truncate">{name}</span>
                </button>
              ))}
            </section>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmStop}
        title="Stop all servers?"
        message={`This stops ${running.length} running ${running.length === 1 ? "server" : "servers"}.`}
        confirmLabel="Stop All"
        onConfirm={() => {
          setConfirmStop(false);
          run(stopAll(), "Failed to stop all projects");
        }}
        onCancel={() => setConfirmStop(false)}
      />
    </div>
  );
}

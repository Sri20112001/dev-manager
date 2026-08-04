import { Link } from "react-router-dom";
import { useProjects } from "../context/ProjectsContext";
import Badge from "../components/Badge";

function StatCard({
  icon,
  label,
  value,
  sub,
  accent,
}: {
  icon: string;
  label: string;
  value: React.ReactNode;
  sub?: string;
  accent?: string;
}) {
  return (
    <div className="bg-surface-container-low border border-outline-variant rounded-xl p-lg flex flex-col gap-sm">
      <div className="flex items-center gap-2 text-on-surface-variant">
        <span className={`material-symbols-outlined text-xl ${accent ?? ""}`}>{icon}</span>
        <span className="font-label-caps text-label-caps uppercase">{label}</span>
      </div>
      <span className="font-headline-lg text-headline-lg text-on-surface leading-none">{value}</span>
      {sub && <span className="font-body-sm text-body-sm text-on-surface-variant">{sub}</span>}
    </div>
  );
}

function SkeletonCard() {
  return <div className="h-28 bg-surface-container-high border border-outline-variant/50 rounded-xl animate-pulse" />;
}

export default function Home() {
  const { projects, loading, resourceStats } = useProjects();

  const total = projects.length;
  const running = projects.filter((p) => p.status === "running");
  const stopped = total - running.length;
  const ready = running.filter((p) => p.port).length;

  const systemCpu = resourceStats?.system_cpu ?? 0;
  const totalMem = resourceStats?.total_memory ?? 0;
  const usedMem = resourceStats?.used_memory ?? 0;
  const memPercent = totalMem > 0 ? Math.round((usedMem / totalMem) * 100) : 0;

  return (
    <div className="flex flex-col gap-lg">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-headline-md text-headline-md text-on-surface font-semibold tracking-tight">Dashboard</h1>
          <p className="font-body-sm text-body-sm text-on-surface-variant">
            Overview of your development environment
          </p>
        </div>
        <Link
          to="/project"
          className="flex items-center gap-1.5 bg-primary-container text-on-primary-container font-label-caps text-xs px-md py-sm rounded-lg hover:brightness-110 active:scale-95 transition-all"
        >
          <span className="material-symbols-outlined text-[16px]">account_tree</span>
          {/* Manage Projects */}
        </Link>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter">
        {loading ? (
          <>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : (
          <>
            <StatCard icon="folder_copy" label="Projects" value={total} sub={`${Object.keys(new Set(projects.map((p) => p.group))).length} groups`} />
            <StatCard icon="play_circle" label="Running" value={running.length} sub={`${ready} reachable`} accent="text-tertiary" />
            <StatCard icon="stop_circle" label="Stopped" value={stopped} />
            <StatCard
              icon="speed"
              label="CPU"
              value={`${systemCpu.toFixed(1)}%`}
              sub={`${memPercent}% memory · ${(usedMem / 1024 / 1024 / 1024).toFixed(1)}GB`}
              accent="text-primary"
            />
          </>
        )}
      </div>

      <div className="bg-surface-container-low border border-outline-variant rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-lg py-sm bg-surface-container border-b border-outline-variant">
          <div className="flex items-center gap-md">
            <span className="material-symbols-outlined text-primary text-lg">bolt</span>
            <span className="font-headline-md text-headline-md text-on-surface">Running now</span>
            <span className="font-code-sm text-code-sm text-on-surface-variant">{running.length} active</span>
          </div>
        </div>
        {running.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-on-surface-variant">
            <span className="material-symbols-outlined text-5xl mb-3">wb_shade</span>
            <p className="font-headline-md text-headline-md">No servers running</p>
            <p className="font-body-sm text-body-sm">
              Head over to the{" "}
              <Link to="/project" className="text-primary underline underline-offset-2">
                project tree
              </Link>{" "}
              to start something.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-outline-variant/30">
            {running.map((p) => (
              <li key={p.name} className="px-lg py-3 flex items-center gap-md hover:bg-surface-container transition-colors">
                <span className="w-2 h-2 rounded-full bg-tertiary status-pulse shrink-0" />
                <div className="min-w-0">
                  <p className="font-body-md text-body-md text-on-surface font-medium truncate">{p.name}</p>
                  <p className="font-label-caps text-label-caps text-on-surface-variant uppercase">{p.framework}</p>
                </div>
                <span className="ml-auto shrink-0">
                  {p.port ? (
                    <a
                      href={`http://localhost:${p.port}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-code-sm text-code-sm text-primary font-bold hover:underline"
                    >
                      :{p.port}
                      <span className="material-symbols-outlined text-[14px]">open_in_new</span>
                    </a>
                  ) : (
                    <Badge tone="warn" dot>
                      Starting
                    </Badge>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
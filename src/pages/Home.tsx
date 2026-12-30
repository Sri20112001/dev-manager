import { useMemo } from "react";
import { useProjects } from "../context/ProjectsContext";
import HomeHeader from "../components/home/HomeHeader";
import StatCard from "../components/home/StatCard";
import SkeletonCard from "../components/home/SkeletonCard";
import SystemResourcesPanel from "../components/home/SystemResourcesPanel";
import FrameworkBreakdown from "../components/home/FrameworkBreakdown";
import RunningProjectsList from "../components/home/RunningProjectsList";
import RecentlyRunList from "../components/home/RecentlyRunList";
import { formatMemory } from "../utils/format";
import { Folder, PlayCircle, StopCircle, AppWindow } from "../components/ui/icons";

export default function Home() {
  const { projects: allProjects, loading, health, resourceStats } = useProjects();

  // Workspaces only group services, so counting them would make the totals disagree.
  const projects = useMemo(() => allProjects.filter((p) => p.kind === "service"), [allProjects]);
  const total = projects.length;
  const running = projects.filter((p) => p.status === "running");
  const stopped = projects.filter((p) => p.status !== "running");
  const previouslyRun = stopped
    .filter((p) => p.last_run != null)
    .sort((a, b) => (b.last_run ?? 0) - (a.last_run ?? 0));
  const ready = running.filter((p) => health[p.id] === "ready").length;

  const systemCpu = resourceStats?.system_cpu ?? 0;
  const totalMem = resourceStats?.total_memory ?? 0;
  const usedMem = resourceStats?.used_memory ?? 0;
  const memPercent = totalMem > 0 ? Math.round((usedMem / totalMem) * 100) : 0;
  const totalMemGb = (totalMem / 1024 / 1024 / 1024).toFixed(1);
  const usedMemGb = (usedMem / 1024 / 1024 / 1024).toFixed(1);

  const gpu = resourceStats?.gpu;
  const gpuPercent = gpu?.available ? gpu.utilization : null;
  const gpuMem =
    gpu?.available && gpu.memory_total_bytes > 0
      ? `${formatMemory(gpu.memory_used_bytes)} / ${formatMemory(gpu.memory_total_bytes)}`
      : null;
  const gpuVendor = gpu?.available ? gpu.vendor : null;

  const frameworks = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of projects) counts.set(p.framework, (counts.get(p.framework) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [projects]);

  const maxFrameworkCount = frameworks.length > 0 ? Math.max(...frameworks.map(([, n]) => n)) : 1;

  return (
    <div className="flex flex-col gap-lg">
      <HomeHeader />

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
            <StatCard
              icon={Folder}
              label="Projects"
              value={total}
              sub={`${new Set(projects.map((p) => p.group)).size} groups`}
            />
            <StatCard
              icon={PlayCircle}
              label="Running"
              value={running.length}
              sub={`${ready} reachable`}
              accent="text-tertiary"
            />
            <StatCard icon={StopCircle} label="Stopped" value={stopped.length} />
            <StatCard
              icon={AppWindow}
              label="Frameworks"
              value={frameworks.length}
              sub={frameworks.length > 0 ? `Top: ${frameworks[0][0]}` : "none detected"}
              accent="text-primary"
            />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter">
        <SystemResourcesPanel
          loading={loading}
          cpuPercent={systemCpu}
          memPercent={memPercent}
          usedMemGb={usedMemGb}
          totalMemGb={totalMemGb}
          gpuPercent={gpuPercent}
          gpuMem={gpuMem}
          gpuVendor={gpuVendor}
        />
        <FrameworkBreakdown loading={loading} frameworks={frameworks} maxCount={maxFrameworkCount} />
      </div>

      <RunningProjectsList running={running} health={health} />
      <RecentlyRunList projects={previouslyRun} />
    </div>
  );
}

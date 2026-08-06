import { useState, useMemo } from "react";
import { useProjects } from "../context/ProjectsContext";
import ProjectTree from "../components/project/ProjectTree";
import SearchBar, { SortKey } from "../components/ui/SearchBar";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import { FolderX } from "../components/ui/icons";
import { useToast } from "../components/ui/Toast";

type Filter = "all" | "running" | "stopped";

function SkeletonGroup() {
  return (
    <div className="bg-surface-container-low border border-outline-variant rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-lg py-sm bg-surface-container border-b border-outline-variant">
        <div className="h-4 w-40 bg-surface-variant rounded animate-pulse" />
        <div className="h-3 w-20 bg-surface-variant rounded animate-pulse" />
      </div>
      {[...Array(3)].map((_, i) => (
        <div key={i} className="px-lg py-3 flex items-center gap-md border-b border-outline-variant/30 last:border-0">
          <div className="h-4 w-32 bg-surface-variant rounded animate-pulse" />
          <div className="h-4 w-16 bg-surface-variant rounded animate-pulse" />
          <div className="h-4 w-10 bg-surface-variant rounded animate-pulse ml-auto" />
        </div>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const { projects, loading, health, loadProjects, startProject, stopProject, restartProject, installDeps, startAll, stopAll } =
    useProjects();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [framework, setFramework] = useState("all");
  const [sort, setSort] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [confirmStopAll, setConfirmStopAll] = useState(false);

  const frameworks = useMemo(
    () => [...new Set(projects.map((p) => p.framework))].sort((a, b) => a.localeCompare(b)),
    [projects]
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return projects.filter((p) => {
      const matchesSearch =
        p.name.toLowerCase().includes(q) ||
        p.framework.toLowerCase().includes(q) ||
        p.group.toLowerCase().includes(q);
      const matchesFilter =
        filter === "all" ||
        (filter === "running" && p.status === "running") ||
        (filter === "stopped" && p.status === "stopped");
      const matchesFramework = framework === "all" || p.framework === framework;
      return matchesSearch && matchesFilter && matchesFramework;
    });
  }, [projects, search, filter, framework]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => a.name.localeCompare(b.name));
  }, [filtered]);

  const runningCount = projects.filter((p) => p.status === "running").length;

  const handleStart = async (name: string) => {
    const ok = await startProject(name);
    if (!ok) toast("error", `Failed to start ${name}`);
  };
  const handleStop = async (name: string) => {
    const ok = await stopProject(name);
    if (!ok) toast("error", `Failed to stop ${name}`);
  };
  const handleRestart = async (name: string) => {
    const ok = await restartProject(name);
    if (!ok) toast("error", `Failed to restart ${name}`);
    else toast("info", `Restarting ${name}...`);
  };
  const handleInstallDeps = async (name: string) => {
    const ok = await installDeps(name);
    if (!ok) toast("error", `Failed to install deps for ${name}`);
    else toast("info", `Installing dependencies for ${name}...`);
  };
  const handleStartAll = async () => {
    const ok = await startAll();
    if (!ok) toast("error", "Failed to start all projects");
  };
  const handleStopAll = async () => {
    setConfirmStopAll(false);
    const ok = await stopAll();
    if (!ok) toast("error", "Failed to stop all projects");
  };

  const startGroup = async (group: string) => {
    const targets = filtered.filter((p) => p.group === group && p.status === "stopped");
    for (const p of targets) {
      if (!(await startProject(p.name))) toast("error", `Failed to start ${p.name}`);
    }
  };
  const stopGroup = async (group: string) => {
    const targets = filtered.filter((p) => p.group === group && p.status === "running");
    for (const p of targets) {
      if (!(await stopProject(p.name))) toast("error", `Failed to stop ${p.name}`);
    }
  };

  return (
    <div className="flex flex-col gap-lg">
      <SearchBar
        projectsLength={projects.length}
        startAll={handleStartAll}
        stopAll={() => setConfirmStopAll(true)}
        loadProjects={loadProjects}
        search={search}
        onSearchChange={setSearch}
        filter={filter}
        onFilterChange={setFilter}
        frameworks={frameworks}
        framework={framework}
        onFrameworkChange={setFramework}
        sort={sort}
        onSortChange={setSort}
        sortDir={sortDir}
        onSortDirChange={setSortDir}
      />

      {loading ? (
        <div className="flex flex-col gap-gutter">
          <SkeletonGroup />
          <SkeletonGroup />
          <SkeletonGroup />
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-on-surface-variant">
          <FolderX className="text-6xl mb-4" />
          <p className="font-headline-md text-headline-md">No projects found</p>
          <p className="font-body-sm text-body-sm">Try adjusting your search or filter</p>
        </div>
      ) : (
        <ProjectTree
          projects={sorted}
          health={health}
          sortKey={sort}
          sortDir={sortDir}
          onStart={handleStart}
          onStop={handleStop}
          onRestart={handleRestart}
          onInstallDeps={handleInstallDeps}
          onStartGroup={startGroup}
          onStopGroup={stopGroup}
        />
      )}

      <ConfirmDialog
        open={confirmStopAll}
        title="Stop all servers?"
        message={`This will terminate all running development servers (${runningCount} running).`}
        confirmLabel="Stop All"
        onConfirm={handleStopAll}
        onCancel={() => setConfirmStopAll(false)}
      />
    </div>
  );
}
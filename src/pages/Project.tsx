import { useState, useMemo, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { useProjects } from "../context/ProjectsContext";
import ProjectTree from "../components/project/ProjectTree";
import ProjectGrid from "../components/project/ProjectGrid";
import ProjectHero, { ProjectView } from "../components/project/ProjectHero";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import type { SortKey } from "../components/ui/searchOptions";
import { FolderX, Sparkles } from "../components/ui/icons";
import { useToast } from "../components/ui/Toast";
import type { AppSettings, Project } from "../types";

type Filter = "all" | "running" | "stopped";

function SkeletonCard() {
  return (
    <div className="rounded-xl border border-outline-variant bg-surface-container-low p-lg flex flex-col gap-md animate-pulse">
      <div className="flex items-start justify-between gap-sm">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-lg bg-surface-container-high" />
          <div className="flex flex-col gap-2">
            <div className="h-4 w-28 bg-surface-container-high rounded" />
            <div className="h-3 w-20 bg-surface-container-high rounded" />
          </div>
        </div>
        <div className="h-5 w-16 bg-surface-container-high rounded-full" />
      </div>
      <div className="flex gap-2">
        <div className="h-5 w-14 bg-surface-container-high rounded-md" />
        <div className="h-5 w-14 bg-surface-container-high rounded-md" />
      </div>
      <div className="grid grid-cols-2 gap-md">
        <div className="flex flex-col gap-2">
          <div className="h-3 w-10 bg-surface-container-high rounded" />
          <div className="h-1.5 bg-surface-container-high rounded-full" />
        </div>
        <div className="flex flex-col gap-2">
          <div className="h-3 w-10 bg-surface-container-high rounded" />
          <div className="h-1.5 bg-surface-container-high rounded-full" />
        </div>
      </div>
    </div>
  );
}

function SkeletonSection() {
  return (
    <div className="flex flex-col gap-lg">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-surface-container-high animate-pulse" />
        <div className="w-8 h-8 rounded-lg bg-surface-container-high animate-pulse" />
        <div className="flex flex-col gap-2 flex-1">
          <div className="h-4 w-32 bg-surface-container-high rounded animate-pulse" />
          <div className="h-3 w-24 bg-surface-container-high rounded animate-pulse" />
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    </div>
  );
}

export default function Project() {
  const { projects, loading, health, loadProjects, startProject, stopProject, restartProject, installDeps, startAll, stopAll } =
    useProjects();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [framework, setFramework] = useState("all");
  const [sort, setSort] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [view, setView] = useState<ProjectView>("grid");
  const [confirmStopAll, setConfirmStopAll] = useState(false);
  const [sequences, setSequences] = useState<Record<string, string[]>>({});

  useEffect(() => {
    let cancelled = false;
    invoke<AppSettings>("get_settings")
      .then((settings) => {
        if (!cancelled) setSequences(settings.sequences ?? {});
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const runSequence = async (name: string) => {
    try {
      await invoke("run_sequence", { name });
      toast("info", `Starting sequence "${name}"...`);
    } catch (err) {
      toast("error", `Failed to run sequence: ${err}`);
    }
  };

  const frameworks = useMemo(
    () => [...new Set(projects.map((p) => p.framework))].sort((a, b) => a.localeCompare(b)),
    [projects]
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    const byId = new Map(projects.map((p) => [p.id, p]));
    const matches = (p: Project) =>
      p.name.toLowerCase().includes(q) ||
      p.framework.toLowerCase().includes(q) ||
      p.group.toLowerCase().includes(q);
    // A matching workspace brings the services inside it along.
    const matchesWithParents = (p: Project): boolean => {
      if (matches(p)) return true;
      const parent = p.parent_id ? byId.get(p.parent_id) : undefined;
      return parent ? matchesWithParents(parent) : false;
    };
    return projects.filter((p) => {
      const matchesSearch = matchesWithParents(p);
      const matchesFilter =
        filter === "all" ||
        (filter === "running" && (p.status === "running" || p.status === "partial")) ||
        (filter === "stopped" && p.status === "stopped");
      const matchesFramework = framework === "all" || p.framework === framework;
      return matchesSearch && matchesFilter && matchesFramework;
    });
  }, [projects, search, filter, framework]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => a.name.localeCompare(b.name));
  }, [filtered]);

  const services = projects.filter((p) => p.kind === "service");
  const runningCount = services.filter((p) => p.status === "running").length;
  const stoppedCount = services.length - runningCount;

  const handleStart = async (id: string) => {
    const ok = await startProject(id);
    if (!ok) toast("error", `Failed to start`);
  };
  const handleStop = async (id: string) => {
    const ok = await stopProject(id);
    if (!ok) toast("error", `Failed to stop`);
  };
  const handleRestart = async (id: string) => {
    const ok = await restartProject(id);
    if (!ok) toast("error", `Failed to restart`);
    else toast("info", `Restarting...`);
  };
  const handleInstallDeps = async (id: string) => {
    const ok = await installDeps(id);
    if (!ok) toast("error", `Failed to install deps`);
    else toast("info", `Installing dependencies...`);
  };

  const toRelative = (abs: string, root: string) => {
    const sep = root.includes("\\") ? "\\" : "/";
    const normalizedRoot = root.endsWith(sep) ? root : root + sep;
    if (abs.startsWith(normalizedRoot)) return abs.slice(normalizedRoot.length);
    return abs.split(/[\\/]/).pop() ?? abs;
  };

  const handleSetEntryFile = async (id: string) => {
    const project: Project | undefined = projects.find((p) => p.id === id);
    if (!project) return;
    if (project.kind === "workspace") return;
    try {
      const filters =
        project.runtime === "python"
          ? [{ name: "Python", extensions: ["py"] }]
          : project.runtime === "go"
            ? [{ name: "Go", extensions: ["go"] }]
            : project.runtime === "rust"
              ? [{ name: "Rust", extensions: ["rs"] }]
              : [
                  {
                    name: "JavaScript / TypeScript",
                    extensions: ["js", "mjs", "cjs", "ts", "mts", "cts"],
                  },
                ];
      const selected = await open({
        directory: false,
        multiple: false,
        title: "Select entry file",
        defaultPath: project.path,
        filters,
      });
      if (!selected || typeof selected !== "string") return;
      const relative = toRelative(selected, project.path);

      const settings = await invoke<AppSettings>("get_settings");
      const overrides = { ...settings.overrides };
      const existing = overrides[id] ?? {};
      overrides[id] = { ...existing, entry_file: relative, start_command: undefined };
      await invoke("save_settings", { settings: { ...settings, overrides } });
      await loadProjects();
      toast("success", `Entry file set for ${project.name}: ${relative}`);
    } catch (err) {
      toast("error", `Failed to set entry file: ${err}`);
    }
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

  // Starting or stopping a workspace already covers everything inside it.
  const withoutNested = (targets: Project[]) => {
    const ids = new Set(targets.map((p) => p.id));
    const parents = new Map(projects.map((p) => [p.id, p.parent_id]));
    return targets.filter((p) => {
      for (let up = p.parent_id; up; up = parents.get(up) ?? null) if (ids.has(up)) return false;
      return true;
    });
  };

  const startGroup = async (group: string) => {
    const targets = withoutNested(
      filtered.filter((p) => p.group === group && p.status === "stopped" && !p.is_root_script)
    );
    for (const p of targets) {
      if (!(await startProject(p.id))) toast("error", `Failed to start ${p.name}`);
    }
  };
  const stopGroup = async (group: string) => {
    const targets = withoutNested(
      filtered.filter((p) => p.group === group && (p.status === "running" || p.status === "partial"))
    );
    for (const p of targets) {
      if (!(await stopProject(p.id))) toast("error", `Failed to stop ${p.name}`);
    }
  };

  const gridHandlers = {
    onStart: handleStart,
    onStop: handleStop,
    onRestart: handleRestart,
    onInstallDeps: handleInstallDeps,
    onSetEntryFile: handleSetEntryFile,
    onStartGroup: startGroup,
    onStopGroup: stopGroup,
  };

  return (
    <div className="flex flex-col gap-xl">
      <ProjectHero
        stats={{
          total: services.length,
          running: runningCount,
          stopped: stoppedCount,
          frameworks: new Set(services.map((p) => p.framework)).size,
        }}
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
        view={view}
        onViewChange={setView}
        onRefresh={loadProjects}
        onStartAll={handleStartAll}
        onStopAll={() => setConfirmStopAll(true)}
        sequences={Object.keys(sequences)}
        onRunSequence={runSequence}
      />

      {loading ? (
        <div className="flex flex-col gap-xl">
          <SkeletonSection />
          <SkeletonSection />
        </div>
      ) : filtered.length === 0 ? (
        <div className="relative overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-low py-20 px-lg">
          <div className="pointer-events-none absolute -top-20 right-1/4 w-72 h-72 rounded-full bg-primary/10 blur-3xl animate-blob" />
          <div className="pointer-events-none absolute -bottom-20 left-1/4 w-72 h-72 rounded-full bg-tertiary/10 blur-3xl animate-blob-delayed" />
          <div className="relative flex flex-col items-center justify-center text-center">
            <div className="relative flex items-center justify-center w-16 h-16 rounded-2xl bg-surface-container-high border border-outline-variant mb-4">
              <FolderX className="w-7 h-7 text-on-surface-variant" />
              <span className="absolute -top-1.5 -right-1.5 flex items-center justify-center w-6 h-6 rounded-full bg-primary/15 text-primary border border-primary/20">
                <Sparkles className="w-3.5 h-3.5" />
              </span>
            </div>
            <h2 className="font-headline-md text-headline-md text-on-surface font-bold">No projects found</h2>
            <p className="font-body-sm text-body-sm text-on-surface-variant mt-1 max-w-sm">
              Try adjusting your search or filter, or add a scan directory in settings to discover new projects.
            </p>
          </div>
        </div>
      ) : view === "grid" ? (
        <ProjectGrid projects={sorted} health={health} sortKey={sort} sortDir={sortDir} {...gridHandlers} />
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
          onSetEntryFile={handleSetEntryFile}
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
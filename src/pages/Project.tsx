import { useState, useMemo } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { useProjects } from "../context/ProjectsContext";
import ProjectTree from "../components/project/ProjectTree";
import SearchBar, { SortKey } from "../components/ui/SearchBar";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import { FolderX } from "../components/ui/icons";
import { useToast } from "../components/ui/Toast";
import type { AppSettings, Project } from "../types";

type Filter = "all" | "running" | "stopped";

function SkeletonGroup() {
  return (
    <div className="mb-lg">
      <div className="flex items-center gap-2 mb-sm border-b border-outline-variant/50 pb-2">
        <div className="h-4 w-4 bg-surface-variant rounded animate-pulse" />
        <div className="h-3.5 w-28 bg-surface-variant rounded animate-pulse" />
        <div className="h-3 w-24 bg-surface-variant rounded animate-pulse ml-auto" />
      </div>
      <div className="space-y-1 ml-1 pl-4 border-l border-outline-variant">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-md py-2.5 rounded border border-outline-variant bg-surface-container">
            <div className="w-2 h-2 rounded-full bg-surface-variant animate-pulse shrink-0" />
            <div className="h-3.5 w-32 bg-surface-variant rounded animate-pulse" />
            <div className="h-4 w-14 bg-surface-variant rounded animate-pulse" />
            <div className="h-3.5 w-16 bg-surface-variant rounded animate-pulse ml-auto" />
          </div>
        ))}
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
        (filter === "running" && (p.status === "running" || p.status === "partial")) ||
        (filter === "stopped" && p.status === "stopped");
      const matchesFramework = framework === "all" || p.framework === framework;
      return matchesSearch && matchesFilter && matchesFramework;
    });
  }, [projects, search, filter, framework]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => a.name.localeCompare(b.name));
  }, [filtered]);

  const runningCount = projects.filter((p) => p.status === "running" || p.status === "partial").length;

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

  const startGroup = async (group: string) => {
    const targets = filtered.filter((p) => p.group === group && p.status === "stopped");
    for (const p of targets) {
      if (!(await startProject(p.id))) toast("error", `Failed to start ${p.name}`);
    }
  };
  const stopGroup = async (group: string) => {
    const targets = filtered.filter((p) => p.group === group && (p.status === "running" || p.status === "partial"));
    for (const p of targets) {
      if (!(await stopProject(p.id))) toast("error", `Failed to stop ${p.name}`);
    }
  };

  return (
    <div className="flex flex-col gap-lg">
      <SearchBar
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
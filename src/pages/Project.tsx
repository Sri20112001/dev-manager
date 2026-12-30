import { useState, useMemo, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { useProjects } from "../context/ProjectsContext";
import ProjectTree from "../components/project/ProjectTree";
import ProjectGrid from "../components/project/ProjectGrid";
import PageHeader from "../components/ui/PageHeader";
import WorkspaceDialog from "../components/project/WorkspaceDialog";
import { useWorkspaces } from "../context/WorkspacesContext";
import { buildCovers } from "../utils/workspaces";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import type { SortKey } from "../components/ui/searchOptions";
import { FolderX, LayoutGrid, ListTree, Play, RefreshCw, Square, ArrowUp, ArrowDown } from "../components/ui/icons";
import { useToast } from "../components/ui/Toast";
import type { AppSettings, Project } from "../types";

type Filter = "all" | "running" | "stopped";
type ProjectView = "grid" | "tree";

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
  const [editing, setEditing] = useState(false);
  const { workspaces, save, remove } = useWorkspaces();
  const [params] = useSearchParams();
  const navigate = useNavigate();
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

  const covers = useMemo(() => buildCovers(projects, workspaces), [projects, workspaces]);
  const cover = covers.find((c) => c.key === (params.get("ws") ?? "")) ?? covers[0];
  const members = cover.services;

  const frameworks = useMemo(
    () => [...new Set(members.map((p) => p.framework))].sort((a, b) => a.localeCompare(b)),
    [members]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const byId = new Map(projects.map((p) => [p.id, p]));
    // A search for a monorepo's name brings the services inside it along.
    const matches = (p: Project): boolean => {
      const own = [p.name, p.framework, p.group, p.port == null ? "" : String(p.port)];
      if (own.some((v) => v.toLowerCase().includes(q))) return true;
      const parent = p.parent_id ? byId.get(p.parent_id) : undefined;
      return parent ? matches(parent) : false;
    };
    return members.filter(
      (p) =>
        matches(p) &&
        (filter === "all" || (filter === "running") === (p.status === "running")) &&
        (framework === "all" || p.framework === framework)
    );
  }, [projects, members, search, filter, framework]);

  const sorted = useMemo(() => {
    const value = (p: Project): string | number => {
      switch (sort) {
        case "group":
          return p.group;
        case "framework":
          return p.framework;
        case "port":
          return p.port ?? Number.MAX_SAFE_INTEGER;
        case "status":
          return p.status === "running" ? 0 : 1;
        default:
          return p.name;
      }
    };
    const sign = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const x = value(a);
      const y = value(b);
      const order = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
      return sign * (order || a.name.localeCompare(b.name));
    });
  }, [filtered, sort, sortDir]);

  // The tree view nests services under their monorepos, so it needs those too.
  const treeProjects = useMemo(() => {
    const byId = new Map(projects.map((p) => [p.id, p]));
    const keep = new Map(filtered.map((p) => [p.id, p]));
    for (const p of filtered) {
      for (let up = p.parent_id; up && byId.has(up); up = byId.get(up)!.parent_id) keep.set(up, byId.get(up)!);
    }
    return [...keep.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [projects, filtered]);

  const busyPorts = useMemo(
    () => new Set(projects.filter((p) => p.status === "running" && p.port != null).map((p) => p.port!)),
    [projects]
  );

  const runningCount = members.filter((p) => p.status === "running").length;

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
    if (cover.kind === "all") {
      if (!(await startAll())) toast("error", "Failed to start all projects");
      return;
    }
    for (const p of members.filter((m) => m.status !== "running" && !m.is_root_script)) {
      if (!(await startProject(p.id))) toast("error", `Failed to start ${p.name}`);
    }
  };
  const handleStopAll = async () => {
    setConfirmStopAll(false);
    if (cover.kind === "all") {
      if (!(await stopAll())) toast("error", "Failed to stop all projects");
      return;
    }
    for (const p of members.filter((m) => m.status === "running")) {
      if (!(await stopProject(p.id))) toast("error", `Failed to stop ${p.name}`);
    }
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
      treeProjects.filter((p) => p.group === group && p.status === "stopped" && !p.is_root_script)
    );
    for (const p of targets) {
      if (!(await startProject(p.id))) toast("error", `Failed to start ${p.name}`);
    }
  };
  const stopGroup = async (group: string) => {
    const targets = withoutNested(
      treeProjects.filter((p) => p.group === group && (p.status === "running" || p.status === "partial"))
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
    <div className="flex flex-col gap-3">
      <PageHeader title={cover.name} subtitle={`${members.length} projects, ${runningCount} running`}>
        {cover.projectId && (
          <Link to={`/project/${encodeURIComponent(cover.projectId)}`} className="btn">
            Open monorepo
          </Link>
        )}
        {cover.kind === "custom" && (
          <button type="button" className="btn" onClick={() => setEditing(true)}>
            Edit workspace
          </button>
        )}
        <input
          type="search"
          aria-label="Search projects"
          placeholder="Search name, port or framework"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="field w-60"
        />
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-primary" onClick={handleStartAll}>
          <Play className="w-3.5 h-3.5" />
          Start all
        </button>
        <button type="button" className="btn" onClick={() => setConfirmStopAll(true)} disabled={runningCount === 0}>
          <Square className="w-3.5 h-3.5" />
          Stop all
        </button>
        <button type="button" className="btn" onClick={loadProjects}>
          <RefreshCw className="w-3.5 h-3.5" />
          Rescan
        </button>
        <select aria-label="Framework" className="field" value={framework} onChange={(e) => setFramework(e.target.value)}>
          <option value="all">All frameworks</option>
          {frameworks.map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </select>
        <select aria-label="Status" className="field" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
          <option value="all">All status</option>
          <option value="running">Running</option>
          <option value="stopped">Stopped</option>
        </select>
        {Object.keys(sequences).length > 0 && (
          <select aria-label="Run a sequence" className="field" value="" onChange={(e) => e.target.value && runSequence(e.target.value)}>
            <option value="">Run a sequence</option>
            {Object.keys(sequences).map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        )}
        <span className="flex-1" />
        {view === "grid" && (
          <>
            <select aria-label="Sort by" className="field" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
              <option value="name">Sort: name</option>
              <option value="status">Sort: status</option>
              <option value="framework">Sort: framework</option>
              <option value="port">Sort: port</option>
              <option value="group">Sort: group</option>
            </select>
            <button
              type="button"
              className="btn w-8 !px-0"
              aria-label={sortDir === "asc" ? "Ascending. Switch to descending" : "Descending. Switch to ascending"}
              onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
            >
              {sortDir === "asc" ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />}
            </button>
          </>
        )}
        <span className="flex gap-0.5 p-0.5 rounded-[7px] border border-outline-variant bg-surface-container-low">
          {([["grid", LayoutGrid, "Grid view"], ["tree", ListTree, "List view"]] as const).map(([id, Icon, label]) => (
            <button
              key={id}
              type="button"
              aria-label={label}
              aria-pressed={view === id}
              title={label}
              onClick={() => setView(id)}
              className={`icon-btn ${view === id ? "!bg-primary/15 !text-primary" : ""}`}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          ))}
        </span>
      </div>

      {loading ? (
        <p className="text-sm text-on-surface-variant">Scanning projects...</p>
      ) : filtered.length === 0 ? (
        <div className="panel flex flex-col items-center gap-2 py-16 text-center">
          <FolderX className="w-7 h-7 text-on-surface-variant" />
          <h2 className="text-base font-semibold">No projects found</h2>
          <p className="max-w-sm text-sm text-on-surface-variant">
            Try another search or filter, or add a scan directory in Settings.
          </p>
        </div>
      ) : view === "grid" ? (
        <ProjectGrid projects={sorted} health={health} busyPorts={busyPorts} {...gridHandlers} />
      ) : (
        <ProjectTree projects={treeProjects} health={health} sortKey={sort} sortDir={sortDir} {...gridHandlers} />
      )}

      <ConfirmDialog
        open={confirmStopAll}
        title={`Stop all servers in ${cover.name}?`}
        message={`This stops ${runningCount} running ${runningCount === 1 ? "server" : "servers"}.`}
        confirmLabel="Stop All"
        onConfirm={handleStopAll}
        onCancel={() => setConfirmStopAll(false)}
      />

      {editing && cover.kind === "custom" && (
        <WorkspaceDialog
          editing={cover.name}
          initialIds={workspaces[cover.name] ?? []}
          projects={projects.filter((p) => p.kind === "service")}
          takenNames={Object.keys(workspaces)}
          onClose={() => setEditing(false)}
          onDelete={async () => {
            try {
              await remove(cover.name);
              setEditing(false);
              navigate("/project");
            } catch (e) {
              toast("error", `Couldn't delete the workspace: ${e}`);
            }
          }}
          onSave={async (name, ids) => {
            try {
              await save(name, ids, cover.name);
              setEditing(false);
              navigate(`/project?ws=${encodeURIComponent(`ws:${name}`)}`);
            } catch (e) {
              toast("error", `Couldn't save the workspace: ${e}`);
            }
          }}
        />
      )}
    </div>
  );
}

import { useState, useCallback, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type { AppSettings } from "../../types";
import type { SettingsUpdateFn } from "../../hooks/useSettingsEditor";
import { useProjects } from "../../context/ProjectsContext";
import SettingsSection from "./SettingsSection";
import SettingsButton from "./SettingsButton";
import TextField from "./TextField";
import EmptyHint from "./EmptyHint";
import { FolderOpen, Folder, CheckSquare, Square, Loader2, X, ChevronRight, ChevronDown, Database, Layers } from "../ui/icons";

interface ScanningSectionProps {
  settings: AppSettings;
  update: SettingsUpdateFn;
}

const basename = (p: string) => p.replace(/[\\/]+$/, "").split(/[\\/]/).pop() ?? p;

export default function ScanningSection({ settings, update }: ScanningSectionProps) {
  const { projects } = useProjects();
  const [newDir, setNewDir] = useState("");
  const [subfolders, setSubfolders] = useState<Record<string, string[]>>({});
  const [dirsLoading, setDirsLoading] = useState<Record<string, boolean>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const loadedRef = useRef<Set<string>>(new Set());

  const loadSubfolders = useCallback(async (root: string) => {
    setDirsLoading((d) => ({ ...d, [root]: true }));
    try {
      const dirs = await invoke<string[]>("list_subdirectories", { path: root });
      setSubfolders((s) => ({ ...s, [root]: dirs }));
    } catch (e) {
      console.error("Failed to list subdirectories:", e);
    } finally {
      setDirsLoading((d) => ({ ...d, [root]: false }));
    }
  }, []);

  useEffect(() => {
    for (const root of settings.scan_directories) {
      if (!loadedRef.current.has(root)) {
        loadedRef.current.add(root);
        loadSubfolders(root);
      }
    }
  }, [settings.scan_directories, loadSubfolders]);

  const addDir = (dir?: string) => {
    const value = (dir ?? newDir).trim();
    if (!value || settings.scan_directories.includes(value)) return;
    update((s) => ({ ...s, scan_directories: [...s.scan_directories, value] }));
    setNewDir("");
  };

  const removeDir = (root: string) => {
    update((s) => ({
      ...s,
      scan_directories: s.scan_directories.filter((d) => d !== root),
      exclude_directories: s.exclude_directories.filter((d) => !d.startsWith(root)),
    }));
  };

  const handleBrowseFolder = async () => {
    try {
      const selected = await open({ directory: true, multiple: false, title: "Select Projects Directory" });
      if (selected && typeof selected === "string") addDir(selected);
    } catch (err) {
      console.error("Directory pick failed:", err);
    }
  };

  const toggleExclude = (path: string) => {
    update((s) => ({
      ...s,
      exclude_directories: s.exclude_directories.includes(path)
        ? s.exclude_directories.filter((d) => d !== path)
        : [...s.exclude_directories, path],
    }));
  };

  const allIncluded = (root: string) => {
    const folders = subfolders[root] ?? [];
    return folders.length === 0 || folders.every((f) => !settings.exclude_directories.includes(f));
  };

  const toggleAll = (root: string) => {
    const folders = subfolders[root] ?? [];
    const excludeAll = folders.some((f) => settings.exclude_directories.includes(f));
    update((s) => {
      const set = new Set(s.exclude_directories);
      if (excludeAll) folders.forEach((f) => set.delete(f));
      else folders.forEach((f) => set.add(f));
      return { ...s, exclude_directories: [...set] };
    });
  };

  const projectsInRoot = (root: string) =>
    projects.filter((p) => p.path.toLowerCase().startsWith(root.toLowerCase())).length;

  const excludedCount = settings.exclude_directories.length;
  const summary = (
    <div className="grid grid-cols-3 gap-xs bg-surface-container-lowest border border-outline-variant/40 rounded-xl p-md">
      {[
        { label: "projects", value: projects.length },
        { label: "scan roots", value: settings.scan_directories.length },
        { label: "excluded", value: excludedCount },
      ].map((stat) => (
        <div key={stat.label} className="flex flex-col items-center gap-0.5">
          <span className="font-code-sm text-code-sm text-on-surface font-semibold">{stat.value}</span>
          <span className="font-label-caps text-label-caps text-on-surface-variant/70 uppercase">{stat.label}</span>
        </div>
      ))}
    </div>
  );

  return (
    <SettingsSection
      icon={FolderOpen}
      title="Project Discovery"
      description="Where DevDock looks for projects. Folders can be excluded per location."
      right={summary}
    >
      <div className="flex items-center justify-between gap-md pb-xs border-b border-outline-variant/30 mb-md">
        <div className="flex items-center gap-2 text-on-surface-variant font-body-sm">
          <Layers className="w-4 h-4" />
          Scan depth
        </div>
        <div className="flex items-center gap-1">
          {[1, 2, 3, 4].map((d) => (
            <button
              key={d}
              onClick={() => update((s) => ({ ...s, scan_depth: d }))}
              className={`px-2.5 py-1 text-xs font-code-sm rounded-md transition-all ${
                (settings.scan_depth ?? 1) === d
                  ? "bg-primary text-on-primary font-semibold"
                  : "bg-surface-container-high text-on-surface-variant hover:text-on-surface"
              }`}
              title={`Scan ${d} level${d > 1 ? "s" : ""} deep`}
            >
              {d}
            </button>
          ))}
          <span className="ml-1 text-[11px] text-on-surface-variant/70">
            {settings.scan_depth && settings.scan_depth > 4 ? `+${settings.scan_depth - 4} levels` : "level(s)"}
          </span>
        </div>
      </div>

      {settings.scan_directories.length > 0 ? (
        <div className="flex flex-col gap-xs">
          {settings.scan_directories.map((root) => {
            const folders = subfolders[root] ?? [];
            const all = allIncluded(root);
            const includedCount = folders.filter((f) => !settings.exclude_directories.includes(f)).length;
            const isOpen = !!expanded[root];
            const projectsCount = projectsInRoot(root);
            return (
              <div key={root} className="bg-surface-container-lowest rounded-xl border border-outline-variant/40 overflow-hidden">
                <div className="flex items-center gap-sm px-md py-2.5">
                  <button
                    onClick={() => setExpanded((e) => ({ ...e, [root]: !e[root] }))}
                    disabled={folders.length === 0 && !dirsLoading[root]}
                    className={`flex items-center gap-sm flex-1 min-w-0 text-left ${
                      folders.length > 0 || dirsLoading[root] ? "cursor-pointer" : "cursor-default"
                    }`}
                  >
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 text-on-surface-variant shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-on-surface-variant shrink-0" />
                    )}
                    <Folder className="text-primary w-[18px] h-[18px] shrink-0" />
                    <span className="flex flex-col min-w-0 leading-tight">
                      <span className="font-code-sm text-code-sm text-on-surface truncate">{basename(root)}</span>
                      <span className="font-body-sm text-on-surface-variant/70 truncate">
                        {dirsLoading[root]
                          ? "scanning folders..."
                          : `${projectsCount} projects · ${folders.length} folders · ${includedCount} included`}
                      </span>
                    </span>
                  </button>
                  {folders.length > 0 && (
                    <button
                      onClick={() => toggleAll(root)}
                      className={`flex items-center gap-1 px-2 py-1 rounded-lg text-label-caps text-[11px] uppercase font-bold transition-colors shrink-0 ${
                        all
                          ? "bg-tertiary-container/20 text-tertiary"
                          : "bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest"
                      }`}
                      title={all ? "All folders included" : `${includedCount}/${folders.length} folders included`}
                    >
                      {all ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                      {all ? "All included" : `${includedCount}/${folders.length}`}
                    </button>
                  )}
                  <button
                    onClick={() => removeDir(root)}
                    className="p-1 text-on-surface-variant hover:text-error hover:bg-error/10 rounded-lg transition-colors shrink-0"
                    title="Remove directory"
                  >
                    <X className="w-[18px] h-[18px]" />
                  </button>
                </div>

                {isOpen && (
                  dirsLoading[root] ? (
                    <div className="px-md pb-2.5 flex items-center gap-2 text-on-surface-variant font-body-sm">
                      <Loader2 className="w-[18px] h-[18px] animate-spin" />
                      Scanning folders...
                    </div>
                  ) : folders.length > 0 ? (
                    <ul className="max-h-64 overflow-y-auto no-scrollbar py-1 border-t border-outline-variant/30">
                      {folders.map((sub) => {
                        const excluded = settings.exclude_directories.includes(sub);
                        return (
                          <li key={sub}>
                            <label className="flex items-center gap-sm px-md py-1.5 hover:bg-surface-container cursor-pointer transition-colors">
                              <input
                                type="checkbox"
                                checked={!excluded}
                                onChange={() => toggleExclude(sub)}
                                className="accent-[color:rgb(var(--primary))] shrink-0"
                              />
                              <Folder
                                className={`w-4 h-4 shrink-0 ${excluded ? "text-error/70" : "text-on-surface-variant"}`}
                              />
                              <span className={`font-body-sm truncate ${excluded ? "text-on-surface-variant line-through" : "text-on-surface"}`}>
                                {basename(sub)}
                              </span>
                              {excluded && (
                                <span className="ml-auto font-label-caps text-label-caps text-error uppercase shrink-0">excluded</span>
                              )}
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <div className="px-md pb-2.5 text-on-surface-variant font-body-sm border-t border-outline-variant/30">
                      No subfolders found in this directory.
                    </div>
                  )
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyHint>No scan directories configured. Using app default parent path.</EmptyHint>
      )}

      {excludedCount > 0 && (
        <div className="flex flex-col gap-xs pt-xs">
          <span className="font-label-caps text-label-caps text-on-surface-variant/70 uppercase tracking-widest">
            Excluded directories
          </span>
          <div className="flex flex-wrap gap-xs">
            {settings.exclude_directories.map((path) => (
              <span
                key={path}
                className="flex items-center gap-1 pl-md pr-xs py-1 rounded-lg bg-surface-container-high border border-outline-variant/40 font-code-sm text-code-sm text-on-surface-variant"
              >
                <Folder className="w-3.5 h-3.5" />
                <span className="truncate max-w-[220px]">{basename(path)}</span>
                <button
                  onClick={() => toggleExclude(path)}
                  className="p-1 rounded hover:text-error hover:bg-error/10 transition-colors"
                  title="Re-include"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="flex gap-xs pt-xs">
        <TextField
          value={newDir}
          onChange={setNewDir}
          onEnter={() => addDir()}
          placeholder="Root folder path (e.g. D:\Projects)"
          className="flex-1"
        />
        <SettingsButton icon={Folder} onClick={handleBrowseFolder}>
          Browse
        </SettingsButton>
        <SettingsButton tone="primary" icon={Database} onClick={() => addDir()}>
          Add
        </SettingsButton>
      </div>
    </SettingsSection>
  );
}
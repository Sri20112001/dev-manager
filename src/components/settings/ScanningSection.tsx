import { useState, useCallback, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type { AppSettings } from "../../types";
import SettingsSection from "./SettingsSection";
import SettingsButton from "./SettingsButton";
import TextField from "./TextField";
import EmptyHint from "./EmptyHint";
import { FolderOpen, Folder, CheckSquare, Square, Loader2, X } from "../ui/icons";

interface ScanningSectionProps {
  settings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
}

const basename = (p: string) => p.replace(/[\\/]+$/, "").split(/[\\/]/).pop() ?? p;

export default function ScanningSection({ settings, setSettings }: ScanningSectionProps) {
  const [newDir, setNewDir] = useState("");
  const [subfolders, setSubfolders] = useState<Record<string, string[]>>({});
  const [dirsLoading, setDirsLoading] = useState<Record<string, boolean>>({});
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

  const addDir = () => {
    const dir = newDir.trim();
    if (!dir || settings.scan_directories.includes(dir)) return;
    setSettings((s) => ({ ...s, scan_directories: [...s.scan_directories, dir] }));
    setNewDir("");
  };

  const removeDir = (root: string) => {
    setSettings((s) => ({ ...s, scan_directories: s.scan_directories.filter((d) => d !== root) }));
  };

  const handleBrowseFolder = async () => {
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: "Select Projects Directory",
      });
      if (selected && typeof selected === "string" && !settings.scan_directories.includes(selected)) {
        setSettings((s) => ({ ...s, scan_directories: [...s.scan_directories, selected] }));
      }
    } catch (err) {
      console.error("Directory pick failed:", err);
    }
  };

  const toggleExclude = (path: string) => {
    setSettings((s) => ({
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
    setSettings((s) => {
      const set = new Set(s.exclude_directories);
      if (excludeAll) folders.forEach((f) => set.delete(f));
      else folders.forEach((f) => set.add(f));
      return { ...s, exclude_directories: [...set] };
    });
  };

  return (
    <SettingsSection
      icon={FolderOpen}
      title="Directories"
      description="Pick which folders to scan. After adding a root folder, choose all its subfolders or select them individually."
    >
      {settings.scan_directories.length > 0 ? (
        <div className="flex flex-col gap-sm">
          {settings.scan_directories.map((root) => {
            const folders = subfolders[root] ?? [];
            const all = allIncluded(root);
            const excludedCount = folders.filter((f) => settings.exclude_directories.includes(f)).length;
            return (
              <div key={root} className="bg-surface-container-lowest rounded-xl border border-outline-variant/40 overflow-hidden">
                <div className="flex items-center justify-between gap-md px-md py-2.5 border-b border-outline-variant/30">
                  <div className="flex items-center gap-sm min-w-0">
                    <Folder className="text-primary w-[18px] h-[18px] shrink-0" />
                    <span className="font-code-sm text-code-sm text-on-surface truncate">{basename(root)}</span>
                  </div>
                  <div className="flex items-center gap-xs shrink-0">
                    {folders.length > 0 && (
                      <button
                        onClick={() => toggleAll(root)}
                        className={`flex items-center gap-1 px-2 py-1 rounded-lg text-label-caps text-[11px] uppercase font-bold transition-colors ${
                          all
                            ? "bg-tertiary-container/20 text-tertiary"
                            : "bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest"
                        }`}
                      >
                        {all ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                        {all ? "All included" : `${folders.length - excludedCount}/${folders.length} selected`}
                      </button>
                    )}
                    <button
                      onClick={() => removeDir(root)}
                      className="p-1 text-on-surface-variant hover:text-error hover:bg-error/10 rounded-lg transition-colors"
                      title="Remove directory"
                    >
                      <X className="w-[18px] h-[18px]" />
                    </button>
                  </div>
                </div>

                {dirsLoading[root] ? (
                  <div className="px-md py-3 flex items-center gap-2 text-on-surface-variant font-body-sm">
                    <Loader2 className="w-[18px] h-[18px] animate-spin" />
                    Scanning folders...
                  </div>
                ) : folders.length > 0 ? (
                  <ul className="max-h-64 overflow-y-auto no-scrollbar py-1">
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
                              className={`w-4 h-4 shrink-0 ${
                                excluded ? "text-error/70" : "text-on-surface-variant"
                              }`}
                            />
                            <span className={`font-body-sm truncate ${excluded ? "text-on-surface-variant line-through" : "text-on-surface"}`}>
                              {basename(sub)}
                            </span>
                            {excluded && (
                              <span className="ml-auto font-label-caps text-label-caps text-error uppercase shrink-0">
                                excluded
                              </span>
                            )}
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="px-md py-3 text-on-surface-variant font-body-sm">
                    No subfolders found in this directory.
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyHint>No scan directories configured. Using app default parent path.</EmptyHint>
      )}

      <div className="flex gap-xs pt-xs">
        <TextField value={newDir} onChange={setNewDir} onEnter={addDir} placeholder="Root folder path (e.g. D:\Projects)" className="flex-1" />
        <SettingsButton icon={Folder} onClick={handleBrowseFolder}>
          Browse
        </SettingsButton>
        <SettingsButton tone="primary" onClick={addDir}>
          Add
        </SettingsButton>
      </div>
    </SettingsSection>
  );
}
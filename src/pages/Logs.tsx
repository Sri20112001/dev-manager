import { useState, useEffect, useRef, useMemo } from "react";
import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import type { LogEntry } from "../types";
import { formatLogTime, logLevelClass } from "../utils/logs";
import { Activity, FolderOpen, Pause, Play, Search, Sparkles, Trash2, X } from "../components/ui/icons";

const LEVELS = ["all", "info", "success", "warn", "error", "debug"];

export default function Logs() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [filter, setFilter] = useState<string>("all");
  const [level, setLevel] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [follow, setFollow] = useState(true);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);

  useEffect(() => {
    invoke<LogEntry[]>("get_all_logs").then(setLogs).catch(console.error);
    const unlistenLog = listen<LogEntry>("process-log", (event) => {
      setLogs((prev) => [...prev.slice(-1999), event.payload]);
    });
    return () => {
      unlistenLog.then((fn) => fn());
    };
  }, []);

  const onScroll = () => {
    const el = scrollerRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    pinned.current = nearBottom;
  };

  useEffect(() => {
    if (follow && pinned.current) {
      scrollerRef.current?.scrollTo({ top: scrollerRef.current.scrollHeight, behavior: "smooth" });
    }
  }, [logs, follow]);

  const filtered = useMemo(() => {
    let out = logs;
    if (filter !== "all") out = out.filter((l) => l.project_id === filter);
    if (level !== "all") out = out.filter((l) => l.level === level);
    if (search.trim()) {
      const q = search.toLowerCase();
      out = out.filter((l) => l.message.toLowerCase().includes(q));
    }
    return out;
  }, [logs, filter, level, search]);

  const projects = [...new Map(logs.map((l) => [l.project_id, l.project_name ?? l.project_id])).entries()];

  const clearLogs = async () => {
    try {
      await invoke("clear_logs", { ids: null });
      setLogs([]);
    } catch (e) {
      console.error("Failed to clear logs:", e);
    }
  };

  const errorCount = logs.filter((l) => l.level === "error").length;

  return (
    <div className="flex flex-col gap-lg h-full">
      <div className="relative overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-low px-lg py-xl">
        <div className="pointer-events-none absolute inset-0 hero-gradient" />
        <div className="pointer-events-none absolute -top-20 -right-16 w-72 h-72 rounded-full bg-error/10 blur-3xl animate-blob" />
        <div className="pointer-events-none absolute -bottom-24 left-1/4 w-72 h-72 rounded-full bg-primary/10 blur-3xl animate-blob-delayed" />
        <div className="relative flex flex-wrap items-center justify-between gap-md">
          <div>
            <div className="inline-flex items-center gap-1.5 px-sm py-0.5 rounded-full bg-error/10 text-error border border-error/20 font-label-caps text-[10px] uppercase font-bold mb-sm">
              <Sparkles className="w-3 h-3" />
              Live Feed
            </div>
            <h1 className="font-headline-lg text-headline-lg text-on-surface font-bold tracking-tight">Logs</h1>
            <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">
              Global output of every project, streamed in real time.
            </p>
          </div>
          <div className="flex items-center gap-sm">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-tertiary/30 bg-tertiary/10 text-tertiary font-code-sm text-[12px]">
              <span className="w-2 h-2 rounded-full bg-tertiary status-pulse" />
              {logs.length} lines
            </span>
            {errorCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-error/30 bg-error/10 text-error font-code-sm text-[12px]">
                <span className="w-2 h-2 rounded-full bg-error" />
                {errorCount} error{errorCount === 1 ? "" : "s"}
              </span>
            )}
            <button
              onClick={() => setFollow((f) => !f)}
              className={`flex items-center gap-2 px-md py-1.5 rounded-lg font-label-caps text-label-caps transition-all ${
                follow
                  ? "bg-tertiary text-on-tertiary"
                  : "bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {follow ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {follow ? "Following" : "Paused"}
            </button>
            <button
              onClick={() => invoke("open_logs_folder").catch(console.error)}
              className="flex items-center gap-2 px-md py-1.5 rounded-lg bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface transition-all font-label-caps text-label-caps"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Open Folder
            </button>
            <button
              onClick={clearLogs}
              className="flex items-center gap-2 px-md py-1.5 rounded-lg bg-surface-container border border-outline-variant text-on-surface-variant hover:text-error hover:border-error/30 transition-all font-label-caps text-label-caps"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-md px-lg py-3 rounded-xl border border-outline-variant bg-surface-container-low">
        <div className="relative w-full sm:w-72 shrink-0">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none w-[15px] h-[15px]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter log lines..."
            className="w-full bg-surface-container border border-outline-variant rounded-lg py-1.5 pl-8 pr-8 text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-on-surface-variant hover:text-on-surface"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="bg-surface-container border border-outline-variant rounded-lg px-md py-1.5 text-on-surface font-body-sm focus:outline-none focus:border-primary"
        >
          <option value="all">All Projects</option>
          {projects.map(([id, name]) => (
            <option key={id} value={id}>{name}</option>
          ))}
        </select>

        <select
          value={level}
          onChange={(e) => setLevel(e.target.value)}
          className="bg-surface-container border border-outline-variant rounded-lg px-md py-1.5 text-on-surface font-body-sm focus:outline-none focus:border-primary"
        >
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {l === "all" ? "All Levels" : l}
            </option>
          ))}
        </select>

        <span className="ml-auto font-code-sm text-[11px] text-on-surface-variant shrink-0">
          <Activity className="inline w-3.5 h-3.5 mr-1" />
          {filtered.length} shown
        </span>
      </div>

      <div className="flex-1 bg-zinc-950 border border-outline-variant rounded-xl overflow-hidden flex flex-col min-h-0">
        <div
          ref={scrollerRef}
          onScroll={onScroll}
          className="flex-1 p-md font-code-sm text-code-sm overflow-y-auto no-scrollbar"
          style={{ minHeight: "600px" }}
        >
          {filtered.length === 0 ? (
            <p className="text-zinc-400">[Dev Manager] Waiting for process output...</p>
          ) : (
            filtered.map((log) => (
              <div
                key={log.id}
                className={`py-[1px] whitespace-pre-wrap break-words ${
                  log.stream === "stderr" ? "border-l-2 border-rose-500/40 pl-2" : ""
                }`}
              >
                <span className="text-zinc-400 mr-3 select-none">{formatLogTime(log.timestamp)}</span>
                {log.message.trim() !== "" ? (
                  <>
                    <span className="text-zinc-400">[{log.project_name ?? log.project_id}]</span>{" "}
                    <span className={logLevelClass(log.level)}>{log.message}</span>
                  </>
                ) : (
                  " "
                )}
              </div>
            ))
          )}
        </div>
        <div className="px-md py-sm bg-surface-container border-t border-outline-variant text-on-surface-variant font-code-sm text-[11px]">
          {filtered.length} lines {filter !== "all" && `(filtered: ${filter})`}
        </div>
      </div>
    </div>
  );
}
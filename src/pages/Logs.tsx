import { useState, useEffect, useRef, useMemo } from "react";
import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import type { LogEntry } from "../types";
import { formatLogTime, logLevelClass } from "../utils/logs";
import { FolderOpen, Pause, Play, Trash2 } from "../components/ui/icons";
import PageHeader from "../components/ui/PageHeader";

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
    <div className="flex flex-col gap-3 h-full">
      <PageHeader
        title="Logs"
        subtitle={`${logs.length} lines${errorCount ? `, ${errorCount} ${errorCount === 1 ? "error" : "errors"}` : ""}`}
      >
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search logs"
          placeholder="Search logs"
          className="field w-56"
        />
        <select aria-label="Level" value={level} onChange={(e) => setLevel(e.target.value)} className="field">
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {l === "all" ? "All levels" : l}
            </option>
          ))}
        </select>
        <button type="button" className="btn" aria-pressed={follow} onClick={() => setFollow((f) => !f)}>
          {follow ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {follow ? "Pause" : "Follow"}
        </button>
        <button type="button" className="btn" onClick={() => invoke("open_logs_folder").catch(console.error)}>
          <FolderOpen className="w-3.5 h-3.5" />
          Open folder
        </button>
        <button type="button" className="btn" onClick={clearLogs}>
          <Trash2 className="w-3.5 h-3.5" />
          Clear
        </button>
      </PageHeader>

      <div className="flex flex-wrap gap-2">
        {[["all", "All projects"] as const, ...projects].map(([id, name]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
            className={`chip ${filter === id ? "chip-on" : ""}`}
          >
            {name}
          </button>
        ))}
      </div>

      <div className="flex-1 bg-[#0d1420] border border-outline-variant rounded-xl overflow-hidden flex flex-col min-h-0">
        <div
          ref={scrollerRef}
          onScroll={onScroll}
          className="flex-1 p-md font-code-sm text-code-sm overflow-y-auto no-scrollbar"
          style={{ minHeight: "300px" }}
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
      </div>
    </div>
  );
}
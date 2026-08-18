import { useState, useEffect, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import type { LogEntry } from "../types";
import { formatLogTime, logLevelClass } from "../utils/logs";

export default function Logs() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [filter, setFilter] = useState<string>("all");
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

  const filtered = filter === "all" ? logs : logs.filter((l) => l.project_id === filter);
  const projects = [...new Map(logs.map((l) => [l.project_id, l.project_name ?? l.project_id])).entries()];

  return (
    <div className="flex flex-col h-full">
      <div className="flex flex-wrap items-center justify-between gap-sm mb-md">
        <h2 className="font-headline-md text-headline-md text-on-surface">Live Logs</h2>
        <div className="flex flex-wrap items-center gap-sm">
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="bg-surface-container-low border border-outline-variant rounded-lg px-md py-sm text-on-surface font-body-sm"
          >
            <option value="all">All Projects</option>
            {projects.map(([id, name]) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </select>
          <button
            onClick={() => setFollow((f) => !f)}
            className={`font-label-caps text-label-caps px-md py-sm rounded-lg transition-all ${
              follow
                ? "bg-tertiary-container/20 text-tertiary"
                : "bg-surface-variant text-on-surface hover:bg-outline-variant"
            }`}
          >
            {follow ? "Following" : "Paused"}
          </button>
          <button
            onClick={() => invoke("open_logs_folder").catch(console.error)}
            className="bg-surface-variant text-on-surface font-label-caps text-label-caps px-md py-sm rounded-lg hover:bg-outline-variant transition-all"
          >
            Open Logs Folder
          </button>
          <button
            onClick={() => setLogs([])}
            className="bg-surface-variant text-on-surface font-label-caps text-label-caps px-md py-sm rounded-lg hover:bg-outline-variant transition-all"
          >
            Clear
          </button>
        </div>
      </div>
      <div className="flex-1 bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden flex flex-col">
        <div
          ref={scrollerRef}
          onScroll={onScroll}
          className="flex-1 p-md font-code-sm text-code-sm overflow-y-auto no-scrollbar"
          style={{ minHeight: "900px" }}
        >
          {filtered.length === 0 ? (
            <p className="text-zinc-500">[Dev Manager] Waiting for process output...</p>
          ) : (
            filtered.map((log) => (
              <div
                key={log.id}
                className={`py-[1px] whitespace-pre-wrap break-words ${
                  log.stream === "stderr" ? "text-error" : "text-on-surface-variant"
                }`}
              >
                <span className="text-zinc-600 mr-3 select-none">{formatLogTime(log.timestamp)}</span>
                {log.message.trim() !== "" ? (
                  <>
                    <span className="text-zinc-500">[{log.project_name ?? log.project_id}]</span>{" "}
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

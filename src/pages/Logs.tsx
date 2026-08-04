import { useState, useEffect, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import type { LogEntry } from "../types";

export default function Logs() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [filter, setFilter] = useState<string>("all");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    invoke<LogEntry[]>("get_all_logs").then(setLogs).catch(console.error);
    const unlistenLog = listen<LogEntry>("process-log", (event) => {
      setLogs((prev) => [...prev.slice(-1999), event.payload]);
    });
    return () => {
      unlistenLog.then((fn) => fn());
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  const filtered = filter === "all" ? logs : logs.filter((l) => l.project === filter);
  const projects = [...new Set(logs.map((l) => l.project))];

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-md">
        <h2 className="font-headline-md text-headline-md text-on-surface">Live Logs</h2>
        <div className="flex items-center gap-sm">
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="bg-surface-container-low border border-outline-variant rounded-lg px-md py-sm text-on-surface font-body-sm"
          >
            <option value="all">All Projects</option>
            {projects.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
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
        <div className="flex-1 p-md font-code-sm text-code-sm overflow-y-auto no-scrollbar" style={{ minHeight: "400px" }}>
          {filtered.length === 0 ? (
            <p className="text-zinc-500">[Dev Manager] Waiting for process output...</p>
          ) : (
            filtered.map((log, i) => (
              <div key={i} className={`py-[1px] ${log.stream === "stderr" ? "text-error" : "text-on-surface-variant"}`}>
                <span className="text-zinc-500">[{log.project}]</span> {log.message}
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>
        <div className="px-md py-sm bg-surface-container border-t border-outline-variant text-on-surface-variant font-code-sm text-[11px]">
          {filtered.length} lines {filter !== "all" && `(filtered: ${filter})`}
        </div>
      </div>
    </div>
  );
}

import { useState, useEffect, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import type { LogEntry } from "../../types";
import { Terminal } from "../ui/icons";

export default function LogPanel() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unlisten = listen<LogEntry>("process-log", (event) => {
      setLogs((prev) => [...prev.slice(-199), event.payload]);
    });
    return () => { unlisten.then((fn) => fn()); };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  const hasActive = logs.length > 0;

  return (
    <div className="mt-auto  bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden flex flex-col">
      <div className="flex justify-between items-center px-md py-sm bg-surface-container border-b border-outline-variant">
        <div className="flex items-center gap-sm">
          <Terminal className="text-primary w-[18px] h-[18px]" />
          <span className="font-label-caps text-label-caps text-on-surface font-bold">System Output</span>
        </div>
        <div className="flex items-center gap-md">
          {hasActive && (
            <span className="font-code-sm text-[11px] text-tertiary flex items-center gap-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-tertiary status-pulse"></span>
              Live
            </span>
          )}
          <button
            onClick={() => setLogs([])}
            className="font-code-sm text-[11px] text-on-surface-variant hover:text-on-surface"
          >
            Clear
          </button>
        </div>
      </div>
      <div className="p-md font-code-sm text-code-sm text-on-surface-variant bg-slate-950 min-h-32 max-h-48 overflow-y-auto no-scrollbar">
        {logs.length === 0 ? (
          <p className="text-zinc-500">[Dev Manager] Ready. Waiting for activity...</p>
        ) : (
          logs.map((log, i) => (
            <div key={log.id ?? i} className={`py-[1px] ${log.stream === "stderr" ? "text-red-400" : ""}`}>
              {log.message.trim() !== "" ? (
              <span className="text-zinc-500">[{log.project_name ?? log.project_id}]</span>
            ) : (
              ""
            )}{" "}
            {log.message}
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}

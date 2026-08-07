import { useEffect, useRef } from "react";
import type { LogEntry } from "../../types";
import { useToast } from "../ui/Toast";
import { Terminal, Hourglass, Power } from "../ui/icons";

const URL_RE = /(https?:\/\/[^\s]+)/g;

function colorClass(stream: string, msg: string) {
  const lower = msg.toLowerCase();
  if (stream === "stderr") return "text-rose-400";
  if (lower.includes("error") || lower.includes("failed")) return "text-rose-400";
  if (lower.includes("warn")) return "text-amber-400";
  if (lower.includes("ready") || lower.includes("local:") || lower.includes("localhost")) {
    return "text-emerald-400";
  }
  if (lower.includes("vite") || lower.includes("npm")) return "text-sky-400";
  return "text-zinc-300";
}

function linkify(text: string, cls: string) {
  const parts = text.split(URL_RE);
  return parts.map((part, i) =>
    /^https?:\/\//.test(part) ? (
      <a key={i} href={part} target="_blank" rel="noreferrer" className="underline text-sky-400 hover:text-sky-300">
        {part}
      </a>
    ) : (
      <span key={i} className={cls}>
        {part}
      </span>
    )
  );
}

interface LogConsoleProps {
  logs: LogEntry[];
  isRunning: boolean;
  follow: boolean;
  onToggleFollow: () => void;
  onClear: () => void;
}

export default function LogConsole({ logs, isRunning, follow, onToggleFollow, onClear }: LogConsoleProps) {
  const { toast } = useToast();
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (follow) bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs, follow]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(logs.map((l) => l.message).join("\n"));
    toast("success", "Logs copied to clipboard");
  };

  return (
    <div className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden shadow-lg flex flex-col flex-1 min-h-0">
      <div className="flex justify-between items-center px-4 py-3 bg-zinc-900/80 border-b border-zinc-800 backdrop-blur-sm">
        <div className="flex items-center gap-2">
          <Terminal className="text-zinc-400 w-[18px] h-[18px]" />
          <span className="font-code-sm text-zinc-200 font-medium">Console Output</span>
          {isRunning && (
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleCopy}
            disabled={logs.length === 0}
            className="px-2 py-1 text-[11px] font-code-sm rounded text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 disabled:opacity-40 transition-all"
          >
            Copy
          </button>
          <button
            onClick={onToggleFollow}
            title={follow ? "Auto-scroll on" : "Auto-scroll off"}
            className={`px-2 py-1 text-[11px] font-code-sm rounded transition-all ${
              follow ? "text-emerald-400 bg-zinc-800/60" : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800"
            }`}
          >
            {follow ? "Follow" : "Paused"}
          </button>
          <div className="w-px h-3 bg-zinc-800" />
          <button
            onClick={onClear}
            className="px-2 py-1 text-[11px] font-code-sm rounded text-zinc-400 hover:text-red-400 hover:bg-zinc-800/50 transition-all"
          >
            Clear
          </button>
        </div>
      </div>

      <div className="p-4 font-mono text-xs bg-zinc-950 flex-1 min-h-0 overflow-y-auto no-scrollbar selection:bg-zinc-700 select-text leading-relaxed">
        {logs.length === 0 ? (
          <div className="flex h-64 flex-col items-center justify-center text-zinc-600 gap-1 font-sans">
            {isRunning ? <Hourglass className="w-5 h-5 animate-spin" /> : <Power className="w-5 h-5" />}
            <p className="text-[11px] tracking-wide font-medium">
              {isRunning ? "Listening for dynamic log outputs..." : "Engine offline. Spin up the server to read logs."}
            </p>
          </div>
        ) : (
          logs.map((log, i) => (
            <div
              key={i}
              className={`whitespace-pre-wrap break-all py-0.5 border-l-2 pl-3 ${
                log.stream === "stderr" ? "border-rose-500/40 bg-rose-950/10" : "border-transparent"
              }`}
            >
              {linkify(log.message, colorClass(log.stream, log.message))}
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      <div className="px-4 py-2 bg-zinc-900/40 border-t border-zinc-800/60 flex justify-between text-zinc-500 font-mono text-[10px]">
        <span>Buffer capacity: 500 lines</span>
        <span>{logs.length} metrics captured</span>
      </div>
    </div>
  );
}
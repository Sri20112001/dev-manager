import { useEffect, useMemo, useRef, useState } from "react";
import type { LogEntry } from "../../types";
import { useToast } from "../ui/Toast";
import { Terminal, Hourglass, Power, AlertTriangle, Search, X, Regex } from "../ui/icons";
import { formatLogTime, logLevelClass, formatBytes } from "../../utils/logs";

const MAX_LOG_BUFFER = 500;
const URL_RE = /(https?:\/\/[^\s]+)/g;

type Filter = "all" | "stdout" | "stderr" | "errors";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "stdout", label: "stdout" },
  { value: "stderr", label: "stderr" },
  { value: "errors", label: "Errors" },
];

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
  const scrollerRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef(new Map<string, HTMLDivElement>());
  const pinned = useRef(true);
  const errorPointer = useRef(0);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [regex, setRegex] = useState(false);
  const [jumpHighlight, setJumpHighlight] = useState<string | null>(null);

  const searchError = useMemo(() => {
    if (!search || !regex) return null;
    try {
      new RegExp(search);
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "Invalid regex";
    }
  }, [search, regex]);

  const searchRe = useMemo(() => {
    if (!search) return null;
    if (!regex) return null;
    try {
      return new RegExp(search);
    } catch {
      return null;
    }
  }, [search, regex]);

  const visible = useMemo(() => {
    let out = logs.slice(-MAX_LOG_BUFFER);
    if (filter === "errors") out = out.filter((l) => l.level === "error");
    else if (filter !== "all") out = out.filter((l) => l.stream === filter);
    if (search) {
      const q = search.toLowerCase();
      out = out.filter((l) => {
        if (regex) return searchRe?.test(l.message) ?? true;
        return l.message.toLowerCase().includes(q);
      });
    }
    return out;
  }, [logs, filter, search, regex, searchRe]);

  const errorIds = useMemo(
    () => logs.filter((l) => l.level === "error").map((l) => l.id),
    [logs]
  );
  const errorCount = errorIds.length;

  const bytes = useMemo(
    () => visible.reduce((acc, l) => acc + l.message.length, 0),
    [visible]
  );

  const onScroll = () => {
    const el = scrollerRef.current;
    if (!el) return;
    pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
  };

  useEffect(() => {
    if (follow && pinned.current) {
      const el = scrollerRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    }
  }, [visible, follow]);

  const jumpToError = () => {
    if (errorIds.length === 0) return;
    errorPointer.current = (errorPointer.current + 1) % errorIds.length;
    const id = errorIds[errorPointer.current];
    const el = lineRefs.current.get(id);
    if (el) {
      el.scrollIntoView({ behavior: "auto", block: "center" });
      setJumpHighlight(id);
      window.setTimeout(() => setJumpHighlight((cur) => (cur === id ? null : cur)), 1200);
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(visible.map((l) => l.message).join("\n"));
    toast("success", "Logs copied to clipboard");
  };

  const showEmpty =
    visible.length === 0
      ? logs.length === 0
        ? isRunning
          ? "Listening for dynamic log outputs..."
          : "Engine offline. Spin up the server to read logs."
        : searchError
          ? `Invalid regex: ${searchError}`
          : "No log lines match the active filter."
      : null;

  return (
    <div className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden shadow-lg flex flex-col shrink-0 h-[480px]">
      <div className="flex flex-wrap gap-2 justify-between items-center px-4 py-3 bg-zinc-900/80 border-b border-zinc-800 backdrop-blur-sm">
        <div className="flex items-center gap-2">
          <Terminal className="text-zinc-400 w-[18px] h-[18px] shrink-0" />
          <span className="font-code-sm text-zinc-200 font-medium">Console Output</span>
          {isRunning && (
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
          )}
          <button
            onClick={jumpToError}
            disabled={errorCount === 0}
            title={errorCount > 0 ? "Jump between errors" : "No errors detected"}
            className="ml-1 flex items-center gap-1 px-2 py-0.5 text-[11px] font-code-sm rounded-md text-rose-400/90 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-30 disabled:hover:bg-rose-500/10 transition-all"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{errorCount} error{errorCount === 1 ? "" : "s"}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
        <div className="relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 text-zinc-400 w-3.5 h-3.5 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={regex ? "Regex filter..." : "Filter lines..."}
            className={`pl-7 pr-7 py-1 text-[11px] font-code-sm rounded-md bg-zinc-900 border focus:outline-none transition-all ${
              searchError
                ? "border-red-500/60 text-red-300"
                : "border-zinc-700 text-zinc-200 focus:border-cyan-500/60"
            } placeholder:text-zinc-400`}
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
        <button
          onClick={() => setRegex((r) => !r)}
          title="Toggle regex mode"
          className={`px-2 py-1 text-[11px] font-code-sm rounded transition-all ${
            regex ? "text-cyan-300 bg-cyan-500/10 border border-cyan-500/30" : "text-zinc-400 hover:text-zinc-300 hover:bg-zinc-800"
          }`}
        >
          <Regex className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={handleCopy}
          disabled={visible.length === 0}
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

      <div className="flex items-center gap-1 px-4 pt-2 pb-1 bg-zinc-900/40 border-b border-zinc-800/60">
        {FILTERS.map((f) => {
          const count =
            f.value === "errors"
              ? errorCount
              : f.value === "all"
              ? logs.length
              : logs.filter((l) => l.stream === f.value).length;
          const active = filter === f.value;
          return (
            <button
              key={f.value}
              onClick={() => setFilter(f.value)}
              className={`px-2.5 py-1 text-[11px] font-code-sm rounded-md transition-all ${
                active
                  ? f.value === "errors"
                    ? "bg-rose-500/20 text-rose-300"
                    : "bg-zinc-800 text-zinc-200"
                  : "text-zinc-400 hover:text-zinc-300 hover:bg-zinc-800/50"
              }`}
            >
              {f.label} {count}
            </button>
          );
        })}
      </div>

      <div
        ref={scrollerRef}
        onScroll={onScroll}
        className="p-4 font-mono text-xs bg-zinc-950 flex-1 min-h-0 overflow-y-auto no-scrollbar selection:bg-zinc-700 select-text leading-relaxed"
      >
        {showEmpty ? (
          <div className="flex h-64 flex-col items-center justify-center text-zinc-400 gap-1 font-sans">
            {logs.length === 0 && (isRunning ? <Hourglass className="w-5 h-5 animate-spin" /> : <Power className="w-5 h-5" />)}
            <p className="text-[11px] tracking-wide font-medium">{showEmpty}</p>
          </div>
        ) : (
          visible.map((log) => (
            <div
              key={log.id}
              ref={(el) => {
                if (el) lineRefs.current.set(log.id, el);
                else lineRefs.current.delete(log.id);
              }}
              className={`flex whitespace-pre-wrap break-words py-0.5 border-l-2 pl-3 ${
                log.stream === "stderr" ? "border-rose-500/40 bg-rose-950/10" : "border-transparent"
              } ${jumpHighlight === log.id ? "bg-amber-400/10" : ""}`}
            >
              <span className="text-zinc-400 mr-3 select-none shrink-0">{formatLogTime(log.timestamp)}</span>
              <span className="min-w-0">{linkify(log.message, logLevelClass(log.level))}</span>
            </div>
          ))
        )}
      </div>

      <div className="px-4 py-2 bg-zinc-900/40 border-t border-zinc-800/60 flex justify-between text-zinc-400 font-mono text-[10px]">
        <span>Buffer capacity: {MAX_LOG_BUFFER} lines</span>
        <span>{visible.length} lines · {formatBytes(bytes)}</span>
      </div>
    </div>
  );
}

import type { LogLevel } from "../types";

export function formatLogTime(ts: number): string {
  const d = new Date(ts * 1000);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

/** Text colour for a log line. For consoles, which stay dark in both themes. */
export function logLevelClass(level: LogLevel): string {
  switch (level) {
    case "error":
      return "text-rose-400";
    case "warn":
      return "text-amber-400";
    case "success":
      return "text-emerald-400";
    case "debug":
      return "text-zinc-400";
    default:
      return "text-zinc-300";
  }
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

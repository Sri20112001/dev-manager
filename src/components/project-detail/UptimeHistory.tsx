import { useMemo } from "react";
import type { RunSession } from "../../hooks/useProjectSessions";
import { History, Clock } from "../ui/icons";

interface UptimeHistoryProps {
  sessions: RunSession[];
}

const BAR_HEIGHT = 64;

function fmtDuration(seconds: number): string {
  const s = Math.floor(seconds);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

function fmtTime(ts: number): string {
  return new Date(ts * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function UptimeHistory({ sessions }: UptimeHistoryProps) {
  const maxDuration = useMemo(
    () => sessions.reduce((a, s) => Math.max(a, s.duration), 0),
    [sessions]
  );
  const last = sessions[sessions.length - 1];
  const activeCount = sessions.filter((s) => s.active).length;

  if (sessions.length === 0) {
    return (
      <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-low/80 p-5">
        <div className="flex items-center gap-2 text-on-surface-variant font-body-sm">
          <History className="w-4 h-4" />
          No run history yet.
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-low/80 p-5">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-tertiary/10 text-tertiary border border-tertiary/20">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-label-caps text-sm font-bold tracking-wider text-on-surface">Uptime History</h3>
            <p className="font-body-sm text-xs text-on-surface-variant/80">
              {activeCount > 0 ? `${activeCount} session${activeCount > 1 ? "s" : ""} running now` : `${sessions.length} recorded session${sessions.length > 1 ? "s" : ""}`}
            </p>
          </div>
        </div>
        {last && (
          <span className="font-code-sm text-[11px] text-on-surface-variant">
            last: {fmtTime(last.started_at)} · {last.active ? "running" : fmtDuration(last.duration)}
          </span>
        )}
      </div>

      <div className="flex items-end gap-1.5 h-20">
        {sessions.map((s, i) => {
          const h = maxDuration > 0 ? Math.max(8, (s.duration / maxDuration) * BAR_HEIGHT) : 8;
          const isLatest = i === sessions.length - 1;
          return (
            <div
              key={i}
              title={`${fmtTime(s.started_at)} → ${s.ended_at ? fmtTime(s.ended_at) : "now"} · ${fmtDuration(s.duration)}`}
              className={`flex-1 min-w-[6px] rounded-t-md transition-all duration-300 ${
                s.active
                  ? "bg-tertiary"
                  : isLatest
                    ? "bg-primary"
                    : "bg-primary/30"
              }`}
              style={{ height: `${h}px` }}
            />
          );
        })}
      </div>
    </section>
  );
}
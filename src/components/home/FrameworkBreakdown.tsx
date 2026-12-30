import FrameworkIcon from "../ui/FrameworkIcon";
import Panel from "./Panel";
import { AppWindow } from "../ui/icons";

export type FrameworkCount = [string, number];

export default function FrameworkBreakdown({
  loading,
  frameworks,
  maxCount,
}: {
  loading: boolean;
  frameworks: FrameworkCount[];
  maxCount: number;
}) {
  const safeMax = maxCount > 0 ? maxCount : 1;

  if (!loading && frameworks.length === 0) {
    return (
      <Panel icon={AppWindow} title="By Framework">
        <p className="text-on-surface-variant font-body-sm py-2">No projects detected yet.</p>
      </Panel>
    );
  }

  return (
    <Panel icon={AppWindow} title="By Framework">
      {loading ? (
        <div className="h-[150px] bg-surface-container-high rounded-lg animate-pulse" />
      ) : (
        /* Fixed-height container with vertical scroll */
        <div className="h-[150px] overflow-y-auto pr-1 space-y-1.5 scrollbar-thin scrollbar-thumb-surface-variant">
          {frameworks.map(([fw, count]) => {
            const pct = Math.round((count / safeMax) * 100);

            return (
              <div
                key={fw}
                className="group relative flex items-center gap-3 px-3 py-2 rounded-lg bg-surface-container-low border border-outline-variant/30 hover:border-outline-variant transition-colors overflow-hidden"
              >
                {/* Visual Bar Fill behind content */}
                <div
                  className="absolute inset-y-0 left-0 bg-primary/10 transition-all duration-300 group-hover:bg-primary/15 pointer-events-none"
                  style={{ width: `${pct}%` }}
                />

                {/* Icon */}
                <span className="relative z-10 w-6 h-6 rounded bg-surface flex items-center justify-center shrink-0 border border-outline-variant/20 shadow-2xs">
                  <FrameworkIcon project={{ name: fw, framework: fw }} className="w-4 h-4" />
                </span>

                {/* Framework Name */}
                <span className="relative z-10 font-body-sm text-on-surface font-medium flex-1 truncate">
                  {fw}
                </span>

                {/* Progress Bar */}
                <div className="relative z-10 w-24 h-1.5 bg-surface-variant/40 rounded-full overflow-hidden shrink-0 hidden sm:block">
                  <div
                    className="h-full bg-primary rounded-full transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                {/* Count Badge */}
                <span className="relative z-10 font-code-sm text-xs text-on-surface-variant font-semibold px-2 py-0.5 rounded bg-surface-variant/40 group-hover:bg-primary group-hover:text-on-primary transition-colors shrink-0">
                  {count}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}
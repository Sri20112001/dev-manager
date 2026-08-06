import { useState } from "react";
import FrameworkIcon from "../ui/FrameworkIcon";
import Panel from "./Panel";
import { AppWindow, ChevronDown } from "../ui/icons";

export type FrameworkCount = [string, number];

const VISIBLE = 4;

export default function FrameworkBreakdown({
  loading,
  frameworks,
  maxCount,
}: {
  loading: boolean;
  frameworks: FrameworkCount[];
  maxCount: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const visible = (expanded ? frameworks : frameworks.slice(0, VISIBLE)).map(([fw, count]) => [fw, count] as const);
  const hidden = frameworks.length - VISIBLE;

  if (!loading && frameworks.length === 0) {
    return (
      <Panel icon={AppWindow} title="By Framework">
        <p className="text-on-surface-variant font-body-sm">No projects detected yet.</p>
      </Panel>
    );
  }

  return (
    <Panel icon={AppWindow} title="By Framework">
      {loading ? (
        <div className="h-24 bg-surface-container-high rounded-lg animate-pulse" />
      ) : (
        <>
          <ul className="flex flex-col gap-sm">
            {visible.map(([fw, count]) => (
              <li key={fw} className="flex items-center gap-sm">
                <span className="w-6 shrink-0">
                  <FrameworkIcon project={{ name: fw, framework: fw } as never} className="text-base" />
                </span>
                <span className="font-body-sm text-on-surface font-medium flex-1">{fw}</span>
                <span className="flex-1 max-w-[40%]">
                  <div className="h-1.5 bg-surface-variant rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary/70 rounded-full"
                      style={{ width: `${(count / maxCount) * 100}%` }}
                    />
                  </div>
                </span>
                <span className="font-code-sm text-code-sm text-on-surface-variant w-6 text-right">{count}</span>
              </li>
            ))}
          </ul>
          {frameworks.length > VISIBLE && (
            <button
              onClick={() => setExpanded((e) => !e)}
              className="mt-sm flex items-center gap-1 font-label-caps text-label-caps text-primary hover:underline"
            >
              <ChevronDown className={`w-2.5 h-2.5 transition-transform ${expanded ? "rotate-180" : ""}`} />
              {expanded ? "Show less" : `Show ${hidden} more`}
            </button>
          )}
        </>
      )}
    </Panel>
  );
}

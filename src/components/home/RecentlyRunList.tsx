import { Link } from "react-router-dom";
import type { Project } from "../../types";
import { formatRelativeTime } from "../../utils/format";
import FrameworkIcon from "../ui/FrameworkIcon";
import { History, ChevronRight } from "../ui/icons";

export default function RecentlyRunList({ projects }: { projects: Project[] }) {
  return (
    <div className="bg-surface-container-low border border-outline-variant rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-lg py-sm bg-surface-container border-b border-outline-variant">
        <div className="flex items-center gap-md">
          <History className="text-on-surface-variant w-5 h-5" />
          <span className="font-headline-md text-headline-md text-on-surface">Previously run</span>
          <span className="font-code-sm text-code-sm text-on-surface-variant">{projects.length} in history</span>
        </div>
      </div>
      {projects.length === 0 ? (
        <div className="px-lg py-8 text-center text-on-surface-variant font-body-sm">
          Projects you run will appear here for quick access.
        </div>
      ) : (
        <ul className="divide-y divide-outline-variant/30">
          {projects.slice(0, 8).map((p) => (
            <li key={p.name}>
              <Link
                to={`/project/${encodeURIComponent(p.name)}`}
                className="px-lg py-2.5 flex items-center gap-md hover:bg-surface-container transition-colors group"
              >
                <FrameworkIcon project={p} className="text-lg size-6 shrink-0" />
                <div className="min-w-0">
                  <p className="font-body-md text-body-md text-on-surface font-medium truncate group-hover:text-primary transition-colors">
                    {p.name}
                  </p>
                  <p className="font-label-caps text-label-caps text-on-surface-variant uppercase">{p.framework}</p>
                </div>
                <span className="ml-auto shrink-0 text-on-surface-variant font-code-sm text-code-sm whitespace-nowrap">
                  {p.last_run ? formatRelativeTime(p.last_run) : "—"}
                </span>
                <ChevronRight className="w-4 h-4 shrink-0 text-on-surface-variant group-hover:text-primary transition-colors" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
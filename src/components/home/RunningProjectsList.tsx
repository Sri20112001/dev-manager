import { Link } from "react-router-dom";
import { invoke } from "@tauri-apps/api/core";
import type { Project } from "../../types";
import Badge from "../ui/Badge";
import FrameworkIcon from "../ui/FrameworkIcon";
import { Zap, Moon, ExternalLink, ChevronRight } from "../ui/icons";

export default function RunningProjectsList({ running }: { running: Project[] }) {
  return (
    <div className="bg-surface-container-low border border-outline-variant rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-lg py-sm bg-surface-container border-b border-outline-variant">
        <div className="flex items-center gap-md">
          <Zap className="text-tertiary w-5 h-5" />
          <span className="font-headline-md text-headline-md text-on-surface">Running now</span>
          <span className="font-code-sm text-code-sm text-on-surface-variant">{running.length} active</span>
        </div>
      </div>
      {running.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-14 text-on-surface-variant">
          <Moon className="text-5xl mb-3" />
          <p className="font-headline-md text-headline-md">No servers running</p>
          <p className="font-body-sm text-body-sm">
            Head over to the{" "}
            <Link to="/project" className="text-primary underline underline-offset-2">
              project tree
            </Link>{" "}
            to start something.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-outline-variant/30">
          {running.map((p) => (
            <li key={p.name}>
              <Link
                to={`/project/${encodeURIComponent(p.name)}`}
                className="px-lg py-3 flex items-center gap-md hover:bg-surface-container transition-colors group"
              >
                <span className="w-2 h-2 rounded-full bg-tertiary status-pulse shrink-0" />
                <FrameworkIcon project={p} className="size-7 shrink-0" />
                <div className="min-w-0">
                  <p className="font-body-md text-body-md text-on-surface font-medium truncate group-hover:text-primary transition-colors">
                    {p.name}
                  </p>
                  <p className="font-label-caps text-label-caps text-on-surface-variant uppercase">{p.framework}</p>
                </div>
                <span className="ml-auto shrink-0">
                  {p.port ? (
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        invoke("open_url", { url: `http://localhost:${p.port}` });
                      }}
                      className="inline-flex items-center gap-1 font-code-sm text-code-sm text-primary font-bold hover:underline"
                    >
                      :{p.port}
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <Badge tone="warn" dot>
                      Starting
                    </Badge>
                  )}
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
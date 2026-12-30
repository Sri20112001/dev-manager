import type { Project } from "../../types";
import { Play, RefreshCw, Square } from "../ui/icons";

interface WorkspaceActionsProps {
  project: Project;
  onStart: (id: string) => Promise<void>;
  onStop: (id: string) => Promise<void>;
  onRestart: (id: string) => Promise<void>;
}

const base = "p-1.5 rounded-md text-on-surface-variant transition-colors";

/** Start, restart and stop for everything inside a workspace, in every view. */
export default function WorkspaceActions({ project, onStart, onStop, onRestart }: WorkspaceActionsProps) {
  return (
    <div className="flex items-center gap-1 shrink-0">
      {project.status !== "running" && (
        <button
          type="button"
          className={`${base} hover:text-tertiary hover:bg-tertiary/10`}
          title={project.status === "partial" ? "Start the rest" : "Start all"}
          onClick={() => onStart(project.id)}
        >
          <Play className="w-[16px] h-[16px]" />
        </button>
      )}
      {project.status !== "stopped" && (
        <>
          <button
            type="button"
            className={`${base} hover:text-primary hover:bg-primary/10`}
            title="Restart running services"
            onClick={() => onRestart(project.id)}
          >
            <RefreshCw className="w-[16px] h-[16px]" />
          </button>
          <button
            type="button"
            className={`${base} hover:text-error hover:bg-error/10`}
            title="Stop all"
            onClick={() => onStop(project.id)}
          >
            <Square className="w-[16px] h-[16px]" />
          </button>
        </>
      )}
    </div>
  );
}

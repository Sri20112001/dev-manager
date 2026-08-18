import { memo } from "react";
import { ChevronRight, FolderOpen, Play, Square } from "../ui/icons";

interface GroupHeaderProps {
  group: string;
  open: boolean;
  running: number;
  total: number;
  onToggle: () => void;
  onStartGroup: (group: string) => Promise<void>;
  onStopGroup: (group: string) => Promise<void>;
}

const GroupHeader = memo(function GroupHeader({
  group,
  open,
  running,
  total,
  onToggle,
  onStartGroup,
  onStopGroup,
}: GroupHeaderProps) {
  const stopped = total - running;
  return (
    <div className="flex items-center gap-2 mb-sm text-on-surface-variant border-b border-outline-variant/50 pb-2">
      <button
        type="button"
        onClick={onToggle}
        title={open ? "Collapse group" : "Expand group"}
        className="p-0.5 rounded text-on-surface-variant hover:text-on-surface transition-colors"
      >
        <ChevronRight className={`w-[18px] h-[18px] transition-transform duration-150 ${open ? "rotate-90" : ""}`} />
      </button>
      <FolderOpen className="w-[18px] h-[18px] shrink-0" />
      <h2 className="font-headline-md text-[14px] font-bold text-on-surface uppercase tracking-wider">{group}</h2>
      <span className="font-code-sm text-[12px] ml-auto shrink-0">
        {total} projects, {running}/{total} running
      </span>
      <div className="flex items-center gap-1">
        {stopped > 0 && (
          <button
            type="button"
            onClick={() => onStartGroup(group)}
            title="Start group"
            className="p-1 rounded text-on-surface-variant hover:text-tertiary hover:bg-surface-container-highest transition-colors"
          >
            <Play className="w-[16px] h-[16px]" />
          </button>
        )}
        {running > 0 && (
          <button
            type="button"
            onClick={() => onStopGroup(group)}
            title="Stop group"
            className="p-1 rounded text-on-surface-variant hover:text-error hover:bg-surface-container-highest transition-colors"
          >
            <Square className="w-[16px] h-[16px]" />
          </button>
        )}
      </div>
    </div>
  );
});

export default GroupHeader;
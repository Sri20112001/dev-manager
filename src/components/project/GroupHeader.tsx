import { memo } from "react";
import Button from "../ui/Button";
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
    <div
      className="flex items-center justify-between px-lg py-sm bg-surface-container border-b border-outline-variant cursor-pointer select-none"
      onClick={onToggle}
    >
      <div className="flex items-center gap-md">
        <ChevronRight
          className={`text-primary w-[18px] h-[18px] transition-transform duration-150 ${open ? "rotate-90" : ""}`}
        />
        <FolderOpen className={`w-[18px] h-[18px] ${open ? "text-primary" : "text-on-surface-variant"}`} />
        <span className="font-headline-md text-headline-md text-on-surface">{group}</span>
        <span className="font-code-sm text-code-sm text-on-surface-variant">
          {running > 0 ? (
            <>
              <span className="text-tertiary">{running}</span>/{total} running
            </>
          ) : (
            `${total} projects`
          )}
        </span>
      </div>
      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
        {stopped > 0 && <Button variant="secondary" icon={Play} onClick={() => onStartGroup(group)} />}
        {running > 0 && <Button variant="outline" icon={Square} onClick={() => onStopGroup(group)} />}
      </div>
    </div>
  );
});

export default GroupHeader;
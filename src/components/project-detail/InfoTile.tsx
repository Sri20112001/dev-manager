import type { LucideIcon } from "../ui/icons";

interface InfoTileProps {
  icon: LucideIcon;
  label: string;
  value: string;
  sub?: string;
  isCode?: boolean;
  clickable?: boolean;
  onClick?: () => void;
  highlight?: boolean;
}

export default function InfoTile({
  icon: Icon,
  label,
  value,
  sub,
  isCode = false,
  clickable = false,
  onClick,
  highlight = false,
}: InfoTileProps) {
  return (
    <button
      onClick={onClick}
      disabled={!clickable}
      title={sub ? `${value} ${sub}` : value}
      className={`flex flex-col gap-1.5 bg-surface-container-lowest border border-outline-variant rounded-xl px-4 py-3 text-left transition-all ${
        clickable ? "hover:border-primary/40 hover:bg-primary-container/5 cursor-pointer group" : "cursor-default"
      }`}
    >
      <div className="flex items-center gap-2">
        <Icon className="w-[15px] h-[15px] text-primary/70 group-hover:text-primary transition-colors" />
        <span className="text-on-surface-variant font-label-caps text-[10px] uppercase tracking-wider font-bold">{label}</span>
      </div>
      <span
        className={`block max-w-full truncate text-sm ${isCode ? "font-mono text-xs tracking-tight" : "font-body-md"} ${
          highlight ? "text-primary font-bold" : "text-on-surface"
        }`}
      >
        {value}
      </span>
      {sub && <span className="block max-w-full truncate font-mono text-[10px] text-on-surface-variant/80">{sub}</span>}
    </button>
  );
}
import { ReactNode } from "react";

interface ListItemProps {
  children: ReactNode;
  onRemove?: () => void;
  hoverTone?: string;
}

export default function ListItem({ children, onRemove, hoverTone = "hover:border-outline-variant/80" }: ListItemProps) {
  return (
    <div
      className={`flex items-center justify-between bg-surface-container-lowest rounded-xl px-md py-2.5 border border-outline-variant/40 ${hoverTone} transition-all`}
    >
      <div className="flex items-center gap-sm min-w-0 flex-1">{children}</div>
      {onRemove && (
        <button
          onClick={onRemove}
          className="p-1 text-on-surface-variant hover:text-error hover:bg-error/10 rounded-lg transition-colors shrink-0 ml-md"
        >
          <span className="material-symbols-outlined text-[18px]">close</span>
        </button>
      )}
    </div>
  );
}
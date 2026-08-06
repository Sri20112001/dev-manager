import { useEffect, useRef, useState } from "react";
import { AppWindow, ArrowUpDown, ArrowUp, ArrowDown, Check, ChevronDown } from "./icons";
export type { SortKey } from "./searchOptions";
import { sortOptions } from "./searchOptions";
import type { SortKey } from "./searchOptions";

interface SearchMenuProps {
  frameworks: string[];
  framework: string;
  onFrameworkChange: (f: string) => void;
  sort: SortKey;
  onSortChange: (s: SortKey) => void;
  sortDir: "asc" | "desc";
  onSortDirChange: (d: "asc" | "desc") => void;
}

export default function SearchMenu({
  frameworks,
  framework,
  onFrameworkChange,
  sort,
  onSortChange,
  sortDir,
  onSortDirChange,
}: SearchMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="w-full flex flex-wrap items-center justify-between gap-sm rounded-xl border border-outline-variant/60 bg-surface-container-low p-sm">
      <div className="relative" ref={ref}>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="inline-flex items-center gap-1.5 bg-surface-container border border-outline-variant/60 rounded-lg px-md py-1.5 text-xs font-medium text-on-surface hover:bg-surface-variant transition-all"
        >
          <AppWindow className="w-[18px] h-[18px] text-primary" />
          <span>Framework</span>
          <span className="font-code-sm text-on-surface-variant max-w-[140px] truncate">
            {framework === "all" ? "All" : framework}
          </span>
          <ChevronDown className={`w-4 h-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>

        {open && (
          <div className="absolute left-0 top-full mt-sm w-56 z-20 bg-surface-container-lowest border border-outline-variant/60 rounded-xl shadow-xl p-sm">
            {["all", ...frameworks].map((fw) => {
              const isActive = framework === fw;
              return (
                <button
                  key={fw}
                  type="button"
                  onClick={() => {
                    onFrameworkChange(fw);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-sm py-1.5 rounded-md font-label-caps text-xs text-left transition-all ${
                    isActive
                      ? "bg-primary-container/30 text-primary font-semibold"
                      : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-highest"
                  }`}
                >
                  {fw === "all" ? "All" : fw}
                  {isActive && <Check className="w-4 h-4" />}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex items-center gap-sm">
        <ArrowUpDown className="w-[18px] h-[18px] text-on-surface-variant" />
        <select
          value={sort}
          onChange={(e) => onSortChange(e.target.value as SortKey)}
          className="bg-surface-container-lowest border border-outline-variant/60 rounded-lg px-sm py-1.5 text-xs font-medium text-on-surface focus:outline-none focus:border-primary cursor-pointer"
        >
          {sortOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => onSortDirChange(sortDir === "asc" ? "desc" : "asc")}
          title={sortDir === "asc" ? "Ascending" : "Descending"}
          className="p-sm text-on-surface-variant hover:text-primary hover:bg-surface-container-highest rounded-lg transition-all"
        >
          {sortDir === "asc" ? <ArrowUp className="w-[18px] h-[18px]" /> : <ArrowDown className="w-[18px] h-[18px]" />}
        </button>
      </div>
    </div>
  );
}
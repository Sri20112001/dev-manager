import { useEffect, useRef, useState } from "react";
import { ArrowUp, ArrowDown, Check, ChevronDown } from "./icons";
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
  const [openFw, setOpenFw] = useState(false);
  const [openSort, setOpenSort] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openFw && !openSort) return;
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpenFw(false);
        setOpenSort(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenFw(false);
        setOpenSort(false);
      }
    };
    window.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onKey);
    };
  }, [openFw, openSort]);

  const currentSort = sortOptions.find((o) => o.value === sort);

  const selectBtn =
    "flex items-center gap-1 text-xs text-on-surface-variant hover:text-on-surface bg-surface-container px-2 py-1.5 rounded border border-outline-variant transition-colors";

  return (
    <div className="flex items-center gap-sm shrink-0" ref={ref}>
      {/* Frameworks */}
      <div className="relative">
        <button
          type="button"
          onClick={() => {
            setOpenFw((o) => !o);
            setOpenSort(false);
          }}
          className={selectBtn}
        >
          <span>{framework === "all" ? "Frameworks" : framework}</span>
          <ChevronDown className="w-4 h-4" />
        </button>
        {openFw && (
          <div className="absolute left-0 top-full mt-sm w-52 z-20 bg-surface-container-lowest border border-outline-variant/60 rounded-lg shadow-xl p-sm">
            {["all", ...frameworks].map((fw) => {
              const isActive = framework === fw;
              return (
                <button
                  key={fw}
                  type="button"
                  onClick={() => {
                    onFrameworkChange(fw);
                    setOpenFw(false);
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

      {/* Sort */}
      <div className="relative">
        <button
          type="button"
          onClick={() => {
            setOpenSort((o) => !o);
            setOpenFw(false);
          }}
          className={selectBtn}
        >
          <span>Sort: {currentSort?.label ?? "Name"}</span>
          <ChevronDown className="w-4 h-4" />
        </button>
        {openSort && (
          <div className="absolute right-0 top-full mt-sm w-52 z-20 bg-surface-container-lowest border border-outline-variant/60 rounded-lg shadow-xl p-sm">
            {sortOptions.map((o) => {
              const isActive = sort === o.value;
              return (
                <button
                  key={o.value}
                  type="button"
                  onClick={() => {
                    onSortChange(o.value);
                    setOpenSort(false);
                  }}
                  className={`w-full flex items-center justify-between px-sm py-1.5 rounded-md font-label-caps text-xs text-left transition-all ${
                    isActive
                      ? "bg-primary-container/30 text-primary font-semibold"
                      : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-highest"
                  }`}
                >
                  {o.label}
                  {isActive && <Check className="w-4 h-4" />}
                </button>
              );
            })}
            <div className="border-t border-outline-variant/40 mt-sm pt-sm flex items-center gap-sm">
              <span className="font-label-caps text-[10px] text-on-surface-variant uppercase tracking-wider ml-sm">
                Direction
              </span>
              <button
                type="button"
                onClick={() => onSortDirChange(sortDir === "asc" ? "desc" : "asc")}
                title={sortDir === "asc" ? "Ascending" : "Descending"}
                className="flex items-center gap-1 ml-auto text-xs text-on-surface-variant hover:text-primary bg-surface-container px-2 py-1 rounded border border-outline-variant transition-colors"
              >
                {sortDir === "asc" ? <ArrowUp className="w-4 h-4" /> : <ArrowDown className="w-4 h-4" />}
                {sortDir === "asc" ? "Asc" : "Desc"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
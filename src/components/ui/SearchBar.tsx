export type { SortKey } from "./SearchMenu";
import SearchMenu, { SortKey } from "./SearchMenu";
import { Play, Square, RefreshCw, Search, X } from "./icons";

type Filter = "all" | "running" | "stopped";

interface SearchBarProps {
  startAll: () => void;
  stopAll: () => void;
  loadProjects: () => void;
  search: string;
  onSearchChange: (v: string) => void;
  filter: Filter;
  onFilterChange: (f: Filter) => void;
  frameworks: string[];
  framework: string;
  onFrameworkChange: (f: string) => void;
  sort: SortKey;
  onSortChange: (s: SortKey) => void;
  sortDir: "asc" | "desc";
  onSortDirChange: (d: "asc" | "desc") => void;
}

export default function SearchBar({
  startAll,
  stopAll,
  loadProjects,
  search,
  onSearchChange,
  filter,
  onFilterChange,
  frameworks,
  framework,
  onFrameworkChange,
  sort,
  onSortChange,
  sortDir,
  onSortDirChange,
}: SearchBarProps) {
  const filterOptions: { label: string; value: Filter }[] = [
    { label: "All", value: "all" },
    { label: "Running", value: "running" },
    { label: "Stopped", value: "stopped" },
  ];

  return (
    <div className="sticky top-0 z-10 flex items-center justify-between gap-md px-lg py-3 border-b border-outline-variant bg-surface/95 backdrop-blur-sm">
      {/* Left: search + filters + selects */}
      <div className="flex items-center gap-md flex-1 min-w-0">
        <div className="relative w-64 shrink-0">
          <Search
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none w-[15px] h-[15px]"
            aria-hidden="true"
          />
          <input
            type="text"
            className="w-full bg-surface-container border border-outline-variant rounded py-1.5 pl-8 pr-3 text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all h-[32px]"
            placeholder="Search projects, frameworks..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-on-surface-variant hover:text-on-surface"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {filterOptions.map((opt) => {
            const isActive = filter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onFilterChange(opt.value)}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                  isActive
                    ? "bg-primary/20 text-primary border-primary/30"
                    : "bg-surface-container text-on-surface-variant border-outline-variant hover:bg-surface-container-highest hover:text-on-surface"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="w-px h-4 bg-outline-variant mx-1 shrink-0" />

        <SearchMenu
          frameworks={frameworks}
          framework={framework}
          onFrameworkChange={onFrameworkChange}
          sort={sort}
          onSortChange={onSortChange}
          sortDir={sortDir}
          onSortDirChange={onSortDirChange}
        />
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-sm shrink-0">
        <button
          type="button"
          onClick={loadProjects}
          aria-label="Refresh projects"
          title="Refresh projects"
          className="p-1.5 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container-highest transition-colors"
        >
          <RefreshCw className="w-[20px] h-[20px]" />
        </button>
        <button
          type="button"
          onClick={stopAll}
          className="flex items-center gap-2 px-3 py-1.5 bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface rounded text-sm font-medium transition-colors"
        >
          <Square className="w-[16px] h-[16px]" />
          Stop All
        </button>
        <button
          type="button"
          onClick={startAll}
          className="flex items-center gap-2 px-3 py-1.5 bg-primary text-on-primary rounded text-sm font-medium hover:brightness-110 transition-all"
        >
          <Play className="w-[16px] h-[16px]" />
          Start All
        </button>
      </div>
    </div>
  );
}
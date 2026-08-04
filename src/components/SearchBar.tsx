type Filter = "all" | "running" | "stopped";

interface SearchBarProps {
  projectsLength: number;
  startAll: () => void;
  stopAll: () => void;
  loadProjects: () => void;
  search: string;
  onSearchChange: (v: string) => void;
  filter: Filter;
  onFilterChange: (f: Filter) => void;
}

export default function SearchBar({
  projectsLength,
  startAll,
  stopAll,
  loadProjects,
  search,
  onSearchChange,
  filter,
  onFilterChange,
}: SearchBarProps) {
  const filterOptions: { label: string; value: Filter }[] = [
    { label: "All", value: "all" },
    { label: "Running", value: "running" },
    { label: "Stopped", value: "stopped" },
  ];

  return (
    <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-md md:py-md w-full">
      
      {/* 1. Header & Counter Badge */}
      <div className="flex items-center gap-sm shrink-0">
        <h1 className="font-headline-md text-headline-md text-on-surface font-semibold tracking-tight whitespace-nowrap">
          Projects
        </h1>
        <span className="bg-surface-container-highest text-on-surface-variant font-label-caps text-xs px-sm py-0.5 rounded-full border border-outline-variant/30 font-medium">
          {projectsLength}
        </span>
      </div>

      {/* 2. Global Actions (Start, Stop, Refresh) */}
      <div className="flex items-center gap-xs shrink-0">
        <button
          type="button"
          onClick={startAll}
          className="flex items-center gap-xs bg-primary-container text-on-primary-container font-label-caps text-xs px-md py-sm rounded-lg hover:brightness-110 active:scale-95 transition-all"
        >
          <span className="material-symbols-outlined text-[16px]">play_arrow</span>
          {/* Start All */}
        </button>

        <button
          type="button"
          onClick={stopAll}
          className="flex items-center gap-xs bg-surface-variant text-on-surface-variant font-label-caps text-xs px-md py-sm rounded-lg hover:bg-outline-variant/50 active:scale-95 transition-all"
        >
          <span className="material-symbols-outlined text-[16px]">stop</span>
          {/* Stop All */}
        </button>

        <button
          type="button"
          onClick={loadProjects}
          aria-label="Refresh projects"
          title="Refresh projects"
          className="p-sm text-on-surface-variant hover:text-primary hover:bg-surface-container-highest rounded-lg transition-all"
        >
          <span className="material-symbols-outlined block text-[18px]">refresh</span>
        </button>
      </div>

      {/* 3. Compact Search Bar */}
      <div className="relative flex-1 min-w-[200px]">
        <span
          className="material-symbols-outlined absolute left-md top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none text-[18px]"
          aria-hidden="true"
        >
          search
        </span>
        <input
          type="text"
          className="w-full bg-surface border border-outline-variant rounded-xl pl-9 pr-8 py-1.5 text-on-surface placeholder-on-surface-variant/70 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
          placeholder="Search servers, ports, paths..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
        />
        {search && (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            className="absolute right-xs top-1/2 -translate-y-1/2 p-xs text-on-surface-variant hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-[16px] block">close</span>
          </button>
        )}
      </div>

      {/* 4. Compact Filter Tabs */}
      <div className="inline-flex items-center gap-0.5 bg-surface-container p-1 rounded-xl border border-outline-variant/60 shrink-0">
        {filterOptions.map((opt) => {
          const isActive = filter === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onFilterChange(opt.value)}
              className={`px-sm py-1 rounded-lg font-label-caps text-xs transition-all font-medium ${
                isActive
                  ? "bg-surface-container-highest text-primary shadow-xs font-semibold"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

    </div>
  );
}
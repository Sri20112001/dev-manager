import { useMemo, useState, useRef, useEffect } from "react";
import type { LucideIcon } from "../ui/icons";
import SearchMenu from "../ui/SearchMenu";
import type { SortKey } from "../ui/searchOptions";
import {
  Activity,
  AppWindow,
  LayoutGrid,
  ListTree,
  Moon,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  X,
  Zap,
  Layers,
  ChevronDown,
} from "../ui/icons";

export type ProjectView = "grid" | "tree";
type Filter = "all" | "running" | "stopped";

interface ProjectHeroProps {
  stats: { total: number; running: number; stopped: number; frameworks: number };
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
  view: ProjectView;
  onViewChange: (v: ProjectView) => void;
  onRefresh: () => void;
  onStartAll: () => void;
  onStopAll: () => void;
  sequences?: string[];
  onRunSequence?: (name: string) => void;
}

function StatChip({
  icon: Icon,
  label,
  value,
  tone,
  pulse,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  tone: string;
  pulse?: boolean;
}) {
  return (
    <div className="flex items-center gap-md px-md py-sm rounded-lg bg-surface-container/70 border border-outline-variant/60 backdrop-blur-sm">
      <span className={`relative flex items-center justify-center w-9 h-9 rounded-lg ${tone}`}>
        <Icon className="w-[18px] h-[18px]" />
        {pulse && (
          <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full rounded-full bg-tertiary opacity-75 animate-ping" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-tertiary" />
          </span>
        )}
      </span>
      <div className="flex flex-col leading-tight">
        <span className="font-headline-md text-headline-md text-on-surface leading-none">{value}</span>
        <span className="font-label-caps text-[10px] uppercase text-on-surface-variant mt-0.5">{label}</span>
      </div>
    </div>
  );
}

export default function ProjectHero({
  stats,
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
  view,
  onViewChange,
  onRefresh,
  onStartAll,
  onStopAll,
  sequences = [],
  onRunSequence,
}: ProjectHeroProps) {
  const [seqOpen, setSeqOpen] = useState(false);
  const seqRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (seqRef.current && !seqRef.current.contains(e.target as Node)) setSeqOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);
  const filterOptions: { label: string; value: Filter }[] = [
    { label: "All", value: "all" },
    { label: "Running", value: "running" },
    { label: "Stopped", value: "stopped" },
  ];

  const chipTone = useMemo(
    () => [
      "bg-primary/10 text-primary border border-primary/20",
      "bg-tertiary/10 text-tertiary border border-tertiary/20",
      "bg-surface-variant/60 text-on-surface-variant border border-outline-variant/60",
      "bg-secondary/10 text-secondary border border-secondary/20",
    ],
    []
  );

  return (
    <div className="relative overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-low">
      {/* Animated gradient wash */}
      <div className="pointer-events-none absolute inset-0 hero-gradient" />

      {/* Drifting blobs */}
      <div className="pointer-events-none absolute -top-24 -left-24 w-80 h-80 rounded-full bg-primary/15 blur-3xl animate-blob" />
      <div className="pointer-events-none absolute -bottom-32 -right-20 w-96 h-96 rounded-full bg-tertiary/10 blur-3xl animate-blob-delayed" />
      <div className="pointer-events-none absolute top-1/3 left-1/2 w-72 h-72 rounded-full bg-secondary/10 blur-3xl animate-blob" />

      <div className="relative flex flex-col gap-lg px-lg py-xl">
        {/* Title + bulk actions */}
        <div className="flex flex-wrap items-end justify-between gap-md">
          <div>
            <div className="inline-flex items-center gap-1.5 px-sm py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 font-label-caps text-[10px] uppercase font-bold mb-sm">
              <Sparkles className="w-3 h-3" />
              Control Deck
            </div>
            <h1 className="font-headline-lg text-headline-lg text-on-surface font-bold tracking-tight">Projects</h1>
            <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">
              Launch, monitor and stop every dev server from one place.
            </p>
          </div>

          <div className="flex items-center gap-sm shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              aria-label="Refresh projects"
              title="Refresh projects"
              className="p-2 rounded-lg bg-surface-container/70 border border-outline-variant/60 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-highest transition-colors"
            >
              <RefreshCw className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={onStopAll}
              className="flex items-center gap-2 px-md py-2 bg-surface-container/70 border border-outline-variant/60 text-on-surface-variant hover:text-error hover:border-error/30 rounded-lg text-sm font-medium transition-colors"
            >
              <Square className="w-4 h-4" />
              Stop All
            </button>
            <button
              type="button"
              onClick={onStartAll}
              className="flex items-center gap-2 px-md py-2 bg-primary text-on-primary rounded-lg text-sm font-medium hover:brightness-110 active:scale-95 transition-all shadow-lg shadow-primary/20"
            >
              <Play className="w-4 h-4" />
              Start All
            </button>
            {sequences.length > 0 && onRunSequence && (
              <div ref={seqRef} className="relative">
                <button
                  type="button"
                  onClick={() => setSeqOpen((o) => !o)}
                  className="flex items-center gap-2 px-md py-2 bg-surface-container/70 border border-outline-variant/60 text-on-surface-variant hover:text-on-surface rounded-lg text-sm font-medium transition-colors"
                >
                  <Layers className="w-4 h-4" />
                  Sequences
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${seqOpen ? "rotate-180" : ""}`} />
                </button>
                {seqOpen && (
                  <div className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-outline-variant/60 bg-surface-container shadow-xl overflow-hidden z-20 animate-card-in">
                    {sequences.map((name) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => {
                          setSeqOpen(false);
                          onRunSequence(name);
                        }}
                        className="flex items-center gap-2 w-full px-md py-2.5 text-left text-sm text-on-surface hover:bg-primary/10 transition-colors"
                      >
                        <Play className="w-3.5 h-3.5 text-primary shrink-0" />
                        <span className="truncate">{name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Stat chips */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-md">
          <StatChip
            icon={AppWindow}
            label="Projects"
            value={stats.total}
            tone={chipTone[0]}
          />
          <StatChip
            icon={Zap}
            label="Running"
            value={stats.running}
            tone={chipTone[1]}
            pulse
          />
          <StatChip
            icon={Moon}
            label="Stopped"
            value={stats.stopped}
            tone={chipTone[2]}
          />
          <StatChip
            icon={Activity}
            label="Frameworks"
            value={stats.frameworks}
            tone={chipTone[3]}
          />
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-md">
          <div className="relative w-full sm:w-72 shrink-0">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none w-[15px] h-[15px]"
              aria-hidden="true"
            />
            <input
              type="text"
              className="w-full bg-surface-container/70 border border-outline-variant/60 rounded-lg py-2 pl-9 pr-8 text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all backdrop-blur-sm"
              placeholder="Search projects, frameworks, groups..."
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

          <div className="flex items-center gap-sm">
            {filterOptions.map((opt) => {
              const isActive = filter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onFilterChange(opt.value)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                    isActive
                      ? "bg-primary text-on-primary border-primary shadow-md shadow-primary/20"
                      : "bg-surface-container/70 text-on-surface-variant border-outline-variant/60 hover:text-on-surface hover:bg-surface-container-highest"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="w-px h-5 bg-outline-variant/60 mx-1 hidden sm:block shrink-0" />

          <SearchMenu
            frameworks={frameworks}
            framework={framework}
            onFrameworkChange={onFrameworkChange}
            sort={sort}
            onSortChange={onSortChange}
            sortDir={sortDir}
            onSortDirChange={onSortDirChange}
          />

          <div className="ml-auto flex items-center gap-1 p-1 rounded-lg bg-surface-container/70 border border-outline-variant/60 backdrop-blur-sm">
            <button
              type="button"
              onClick={() => onViewChange("grid")}
              title="Card grid view"
              className={`p-1.5 rounded-md transition-colors ${
                view === "grid" ? "bg-primary/15 text-primary" : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <LayoutGrid className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => onViewChange("tree")}
              title="Tree view"
              className={`p-1.5 rounded-md transition-colors ${
                view === "tree" ? "bg-primary/15 text-primary" : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <ListTree className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
import { FolderOpen, Router, Power, SlidersHorizontal, LucideIcon } from "../ui/icons";

export type SettingsTab = "scanning" | "ports" | "autostart" | "appearance";

const TABS: { id: SettingsTab; label: string; icon: LucideIcon }[] = [
  { id: "scanning", label: "Directories", icon: FolderOpen },
  { id: "ports", label: "Port Mappings", icon: Router },
  { id: "autostart", label: "Auto-Start", icon: Power },
  { id: "appearance", label: "System & Theme", icon: SlidersHorizontal },
];

interface SettingsTabsProps {
  active: SettingsTab;
  onChange: (tab: SettingsTab) => void;
}

export default function SettingsTabs({ active, onChange }: SettingsTabsProps) {
  return (
    <nav className="flex flex-row md:flex-col gap-xs bg-surface-container-low p-2 rounded-2xl border border-outline-variant/40 sticky top-4">
      {TABS.map((tab) => {
        const isActive = active === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => onChange(tab.id)}
            className={`flex items-center gap-md px-md py-3 rounded-xl font-label-md text-label-md transition-all text-left ${
              isActive
                ? "bg-primary text-on-primary font-semibold shadow-sm"
                : "text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
            }`}
          >
            <tab.icon className="w-5 h-5" />
            <span className="hidden sm:inline">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
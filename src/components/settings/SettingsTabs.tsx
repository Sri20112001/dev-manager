import type { LucideIcon } from "../ui/icons";

export type SettingsTab = "scanning" | "ports" | "autostart" | "sequences" | "appearance" | "companion";

export interface SettingsNavItem {
  id: SettingsTab;
  label: string;
  icon: LucideIcon;
  meta: string;
}

export interface SettingsNavGroup {
  label: string;
  items: SettingsNavItem[];
}

interface SettingsTabsProps {
  groups: SettingsNavGroup[];
  active: SettingsTab;
  onChange: (tab: SettingsTab) => void;
}

export default function SettingsTabs({ groups, active, onChange }: SettingsTabsProps) {
  return (
    <nav aria-label="Settings sections" className="flex flex-wrap gap-2">
      {groups.flatMap((group) => group.items).map((item) => (
        <button
          key={item.id}
          type="button"
          aria-current={active === item.id ? "page" : undefined}
          title={item.meta}
          onClick={() => onChange(item.id)}
          className={`chip gap-1.5 ${active === item.id ? "chip-on" : ""}`}
        >
          <item.icon className="w-3.5 h-3.5" />
          {item.label}
        </button>
      ))}
    </nav>
  );
}

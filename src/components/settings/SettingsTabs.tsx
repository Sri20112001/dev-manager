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
    <nav className="flex flex-col gap-lg sticky top-4 self-start min-w-0">
      {groups.map((group) => (
        <div key={group.label} className="flex flex-col gap-xs">
          <span className="font-label-caps text-label-caps text-on-surface-variant/60 uppercase tracking-widest px-md">
            {group.label}
          </span>
          {group.items.map((item) => {
            const isActive = active === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onChange(item.id)}
                className={`flex items-center gap-md px-md py-2.5 rounded-xl border transition-all text-left ${
                  isActive
                    ? "bg-primary/10 border-primary/30 text-on-surface"
                    : "border-transparent text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                }`}
              >
                <item.icon className={`w-[18px] h-[18px] shrink-0 ${isActive ? "text-primary" : ""}`} />
                <span className="flex flex-col min-w-0 leading-tight">
                  <span className={`font-label-md text-label-md ${isActive ? "font-semibold" : ""}`}>
                    {item.label}
                  </span>
                  {item.meta && (
                    <span className="font-code-sm text-code-sm text-on-surface-variant/70 truncate">{item.meta}</span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
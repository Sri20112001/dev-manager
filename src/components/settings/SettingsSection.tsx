import { ReactNode } from "react";
import type { LucideIcon } from "../ui/icons";

interface SettingsSectionProps {
  icon: LucideIcon;
  iconTone?: string;
  title: string;
  description: string;
  children: ReactNode;
}

export default function SettingsSection({
  icon: Icon,
  iconTone = "text-primary",
  title,
  description,
  children,
}: SettingsSectionProps) {
  return (
    <section className="bg-surface-container-low border border-outline-variant/50 rounded-2xl p-xl flex flex-col gap-md shadow-sm">
      <div className="flex items-center gap-md">
        <Icon className={`w-6 h-6 ${iconTone}`} />
        <div>
          <h3 className="font-title-md text-title-md text-on-surface font-semibold">{title}</h3>
          <p className="font-body-sm text-on-surface-variant">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}
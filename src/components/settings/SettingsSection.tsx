import { ReactNode } from "react";
import type { LucideIcon } from "../ui/icons";

interface SettingsSectionProps {
  icon: LucideIcon;
  iconTone?: string;
  title: string;
  description?: string;
  right?: ReactNode;
  children: ReactNode;
}

export default function SettingsSection({
  icon: Icon,
  iconTone = "text-primary",
  title,
  description,
  right,
  children,
}: SettingsSectionProps) {
  return (
    <section className="flex flex-col gap-md">
      <div className="flex items-start justify-between gap-md flex-wrap">
        <div className="flex items-center gap-md min-w-0">
          <span className={`flex items-center justify-center w-7 h-7 rounded-lg bg-surface-container-high ${iconTone} shrink-0`}>
            <Icon className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h3 className="font-label-caps text-label-caps text-on-surface-variant uppercase tracking-widest">{title}</h3>
            {description && <p className="font-body-sm text-on-surface-variant">{description}</p>}
          </div>
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}
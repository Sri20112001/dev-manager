import { ReactNode } from "react";

interface SettingsSectionProps {
  icon: string;
  iconTone?: string;
  title: string;
  description: string;
  children: ReactNode;
}

export default function SettingsSection({
  icon,
  iconTone = "text-primary",
  title,
  description,
  children,
}: SettingsSectionProps) {
  return (
    <section className="bg-surface-container-low border border-outline-variant/50 rounded-2xl p-xl flex flex-col gap-md shadow-sm">
      <div className="flex items-center gap-md">
        <span className={`material-symbols-outlined text-[24px] ${iconTone}`}>{icon}</span>
        <div>
          <h3 className="font-title-md text-title-md text-on-surface font-semibold">{title}</h3>
          <p className="font-body-sm text-on-surface-variant">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}
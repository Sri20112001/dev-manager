import type { LucideIcon } from "../ui/icons";

export default function Panel({
  icon: Icon,
  title,
  action,
  children,
}: {
  icon: LucideIcon;
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-surface-container-low border border-outline-variant rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-lg py-sm bg-surface-container border-b border-outline-variant">
        <div className="flex items-center gap-md">
          <Icon className="text-primary w-[18px] h-[18px]" />
          <span className="font-headline-md text-headline-md text-on-surface">{title}</span>
        </div>
        {action}
      </div>
      <div className="p-lg">{children}</div>
    </div>
  );
}

import type { LucideIcon } from "../ui/icons";

export default function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  accent,
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  sub?: string;
  accent?: string;
}) {
  return (
    <div className="bg-surface-container-low border border-outline-variant rounded-xl p-lg flex flex-col gap-sm">
      <div className="flex items-center gap-2 text-on-surface-variant">
        <Icon className={`w-5 h-5 ${accent ?? ""}`} />
        <span className="font-label-caps text-label-caps uppercase">{label}</span>
      </div>
      <span className="font-headline-lg text-headline-lg text-on-surface leading-none">{value}</span>
      {sub && <span className="font-body-sm text-body-sm text-on-surface-variant">{sub}</span>}
    </div>
  );
}

export default function Meter({
  label,
  value,
  display,
}: {
  label: string;
  value: number;
  display: string;
}) {
  const pct = Math.min(100, Math.max(0, value));
  const level = pct >= 85 ? "error" : pct >= 60 ? "warn" : "ok";
  const colors = {
    ok: { text: "text-emerald-400", rgb: "34, 197, 94" },
    warn: { text: "text-amber-400", rgb: "245, 158, 11" },
    error: { text: "text-red-400", rgb: "239, 68, 68" },
  }[level];
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <span className="font-label-caps text-label-caps text-on-surface-variant uppercase">{label}</span>
        <span className={`font-code-sm text-code-sm font-semibold ${colors.text}`}>{display}</span>
      </div>
      <div className="h-2.5 bg-surface-variant rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-700 ease-out"
          style={{
            width: `${pct}%`,
            backgroundColor: `rgb(${colors.rgb})`,
            ["--meter-color" as string]: colors.rgb,
          }}
        >
          <div className="meter-fill w-full h-full rounded-full" />
        </div>
      </div>
    </div>
  );
}

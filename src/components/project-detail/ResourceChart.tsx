import { useMemo } from "react";
import type { ProcessMetric } from "../../hooks/useProcessMetrics";
import { formatCpu, formatMemory } from "../../utils/format";

interface ResourceChartsProps {
  series: ProcessMetric[];
}

const WIDTH = 320;
const HEIGHT = 80;

function toPath(values: number[], max: number): string {
  if (values.length === 0) return "";
  const step = WIDTH / Math.max(values.length - 1, 1);
  const pts = values.map((v, i) => {
    const x = i * step;
    const y = HEIGHT - (Math.min(v, max) / max) * HEIGHT;
    return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return pts.join(" ");
}

function gridLines() {
  return [0.25, 0.5, 0.75, 1].map((f) => (
    <line
      key={f}
      x1="0"
      x2={WIDTH}
      y1={HEIGHT * f}
      y2={HEIGHT * f}
      stroke="currentColor"
      strokeOpacity="0.08"
      strokeWidth="1"
    />
  ));
}

function Sparkline({ label, values, max, format }: {
  label: string;
  values: number[];
  max: number;
  format: (v: number) => string;
}) {
  const path = useMemo(() => toPath(values, max), [values, max]);
  const area = path ? `${path} L${WIDTH},${HEIGHT} L0,${HEIGHT} Z` : "";

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <span className="font-label-caps text-xs font-bold tracking-wider text-on-surface-variant">{label}</span>
        <span className="font-code-sm text-on-surface">
          {values.length > 0 ? format(values[values.length - 1]) : "—"}
        </span>
      </div>
      <div className="rounded-lg border border-outline-variant/40 bg-surface-container-lowest p-2">
        {values.length === 0 ? (
          <div className="flex h-20 items-center justify-center text-xs text-on-surface-variant/60">
            Waiting for metrics…
          </div>
        ) : (
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-20 w-full" preserveAspectRatio="none">
            <g className="text-on-surface">{gridLines()}</g>
            <polygon points={area} className="fill-primary/15" />
            <polyline
              points={path}
              fill="none"
              className="stroke-primary"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        )}
      </div>
    </div>
  );
}

export default function ResourceChart({ series }: ResourceChartsProps) {
  const cpuValues = series.map((s) => s.cpu);
  const memValues = series.map((s) => s.memory);
  const gpuValues = series.map((s) => s.gpu ?? 0);
  const hasGpu = gpuValues.some((v) => v > 0);
  const memPeak = memValues.reduce((a, b) => Math.max(a, b), 0);
  const memMax = Math.ceil(memPeak / (1024 * 1024)) * 1024 * 1024;

  return (
    <section
      className={`grid gap-4 rounded-2xl border border-outline-variant/40 bg-surface-container-low/80 p-5 backdrop-blur-md shadow-sm ${
        hasGpu ? "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3" : "grid-cols-1 sm:grid-cols-2"
      }`}
    >
      <Sparkline label="CPU Usage" values={cpuValues} max={100} format={formatCpu} />
      <Sparkline label="Memory Usage" values={memValues} max={memMax} format={formatMemory} />
      {hasGpu && (
        <Sparkline
          label="GPU Usage"
          values={gpuValues}
          max={100}
          format={(v) => `${v.toFixed(1)}%`}
        />
      )}
    </section>
  );
}
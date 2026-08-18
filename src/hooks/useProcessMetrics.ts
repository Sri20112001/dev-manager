import { useEffect, useRef, useState } from "react";
import { useProjectsStore } from "../context/ProjectsContext";

export interface ProcessMetric {
  timestamp: number;
  cpu: number;
  memory: number;
  gpu?: number;
}

const MAX_POINTS = 240;

export function useProcessMetrics(id: string | undefined) {
  const resourceStats = useProjectsStore((s) => s.resourceStats);
  const [series, setSeries] = useState<ProcessMetric[]>([]);
  const buffer = useRef<ProcessMetric[]>([]);

  useEffect(() => {
    if (!id) return;
    const stat = resourceStats?.processes?.[id];
    if (!stat) return;

    const gpuProcess = resourceStats?.gpu?.available
      ? resourceStats.gpu.processes.find(
          (p) =>
            p.pid === stat.pid ||
            p.name.toLowerCase().includes("python")
        )
      : undefined;

    const point: ProcessMetric = {
      timestamp: Date.now(),
      cpu: stat.cpu,
      memory: stat.memory,
      gpu: gpuProcess ? gpuProcess.utilization : undefined,
    };
    const next = [...buffer.current, point];
    if (next.length > MAX_POINTS) next.splice(0, next.length - MAX_POINTS);
    buffer.current = next;
    setSeries(next);
  }, [resourceStats, id]);

  return series;
}
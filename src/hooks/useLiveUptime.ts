import { useEffect, useState } from "react";
import type { Project } from "../types";

/** Uptime in seconds that keeps counting between scans, or null when not running. */
export function useLiveUptime(project: Project | null): number | null {
  const [uptime, setUptime] = useState<number | null>(null);

  useEffect(() => {
    if (project?.status !== "running" || project.uptime_seconds == null) {
      setUptime(null);
      return;
    }
    const startedAt = Date.now() - project.uptime_seconds * 1000;
    const tick = () => setUptime((Date.now() - startedAt) / 1000);
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [project]);

  return uptime;
}

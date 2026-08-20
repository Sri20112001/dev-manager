import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

export interface RunSession {
  started_at: number;
  ended_at: number | null;
  duration: number;
  active: boolean;
}

export function useProjectSessions(id: string | undefined) {
  const [sessions, setSessions] = useState<RunSession[]>([]);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    const load = () =>
      invoke<RunSession[]>("get_project_sessions", { id })
        .then((data) => {
          if (!cancelled) setSessions(data);
        })
        .catch(() => undefined);
    load();
    const interval = setInterval(load, 5000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [id]);

  return sessions;
}
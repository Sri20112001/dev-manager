import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { BridgeStatus } from "../types";

export interface BridgeActions {
  status: BridgeStatus | null;
  loading: boolean;
  refresh: () => Promise<void>;
  setEnabled: (enabled: boolean) => Promise<void>;
  regenerate: () => Promise<void>;
}

export function useBridgeStatus(intervalMs = 4000): BridgeActions {
  const [status, setStatus] = useState<BridgeStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const refresh = useCallback(async () => {
    try {
      const next = await invoke<BridgeStatus>("get_bridge_status");
      setStatus(next);
    } catch {
      setStatus(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const setEnabled = useCallback(
    async (enabled: boolean) => {
      try {
        await invoke("set_bridge_enabled", { enabled });
        await refresh();
      } catch (e) {
        throw e;
      }
    },
    [refresh]
  );

  const regenerate = useCallback(async () => {
    try {
      await invoke("regenerate_bridge_token");
      await refresh();
    } catch (e) {
      throw e;
    }
  }, [refresh]);

  useEffect(() => {
    refresh();
    timer.current = setInterval(refresh, intervalMs);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [refresh, intervalMs]);

  return { status, loading, refresh, setEnabled, regenerate };
}
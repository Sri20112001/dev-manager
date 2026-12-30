import { useEffect } from "react";
import {
  availableMonitors,
  getCurrentWindow,
  PhysicalPosition,
  PhysicalSize,
} from "@tauri-apps/api/window";

/** Physical pixels, as reported by the window. */
interface WindowState {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  maximized: boolean;
}

// v1 stored physical pixels but restored them as logical ones.
const STORAGE_KEY = "devdock.window-state.v2";
const SAVE_DELAY_MS = 400;

function load(): WindowState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as WindowState) : null;
  } catch {
    return null;
  }
}

export function useWindowState() {
  useEffect(() => {
    const win = getCurrentWindow();
    const unlisteners: (() => void)[] = [];
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const save = async () => {
      try {
        const [pos, size, maximized, minimized] = await Promise.all([
          win.outerPosition(),
          win.innerSize(),
          win.isMaximized(),
          win.isMinimized(),
        ]);
        if (minimized) return;
        // Keep the last normal bounds, so un-maximizing returns to them.
        const state: WindowState = maximized
          ? { ...load(), maximized }
          : { x: pos.x, y: pos.y, width: size.width, height: size.height, maximized };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        // ignore transient errors
      }
    };

    const scheduleSave = () => {
      clearTimeout(timer);
      timer = setTimeout(save, SAVE_DELAY_MS);
    };

    const restore = async () => {
      const state = load();
      if (!state) return;
      try {
        if (state.width && state.height) {
          await win.setSize(new PhysicalSize(state.width, state.height));
        }
        const { x, y } = state;
        if (x != null && y != null) {
          // The monitor it was on may have been unplugged.
          const monitors = await availableMonitors();
          const visible = monitors.some(
            (m) =>
              x + 100 < m.position.x + m.size.width &&
              x + (state.width ?? 0) > m.position.x + 100 &&
              y >= m.position.y - 10 &&
              y + 40 < m.position.y + m.size.height
          );
          if (visible) await win.setPosition(new PhysicalPosition(x, y));
        }
        if (state.maximized) await win.maximize();
      } catch (e) {
        console.error("Failed to restore window state:", e);
      }
    };

    const start = async () => {
      await restore();
      for (const listening of [win.onMoved(scheduleSave), win.onResized(scheduleSave)]) {
        const unlisten = await listening;
        if (disposed) unlisten();
        else unlisteners.push(unlisten);
      }
    };
    start().catch((e) => console.error("Failed to track window state:", e));

    return () => {
      disposed = true;
      clearTimeout(timer);
      unlisteners.forEach((unlisten) => unlisten());
    };
  }, []);
}

import { useEffect } from "react";
import { getCurrentWindow, LogicalPosition, LogicalSize } from "@tauri-apps/api/window";

interface WindowState {
  x?: number;
  y?: number;
  width: number;
  height: number;
  maximized: boolean;
}

const STORAGE_KEY = "devdock.window-state";

export function useWindowState() {
  useEffect(() => {
    const win = getCurrentWindow();
    let disposed = false;

    const restore = async () => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const state = JSON.parse(raw) as WindowState;
        const isMax = await win.isMaximized();
        if (!isMax && state.x != null && state.y != null) {
          await win.setPosition(new LogicalPosition(state.x, state.y));
        }
        if (!isMax) {
          await win.setSize(new LogicalSize(state.width, state.height));
        }
        if (state.maximized) {
          await win.maximize();
        }
      } catch (e) {
        console.error("Failed to restore window state:", e);
      }
    };

    const save = async () => {
      try {
        const [pos, size, maximized] = await Promise.all([
          win.innerPosition(),
          win.innerSize(),
          win.isMaximized(),
        ]);
        const state: WindowState = {
          x: pos.x,
          y: pos.y,
          width: size.width,
          height: size.height,
          maximized,
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        // ignore transient errors
      }
    };

    restore();

    const onMove = () => save();
    const onResize = () => save();
    window.addEventListener("tauri:move", onMove);
    window.addEventListener("tauri:resize", onResize);
    window.addEventListener("beforeunload", onMove);

    return () => {
      disposed = true;
      window.removeEventListener("tauri:move", onMove);
      window.removeEventListener("tauri:resize", onResize);
      window.removeEventListener("beforeunload", onMove);
      void disposed;
    };
  }, []);
}
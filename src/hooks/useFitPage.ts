import { useEffect, useRef, useState } from "react";

export const PAGE_WIDTH = 1280;

/** Sizes a desktop-width page so that, scaled down, it fills the box. */
export function useFitPage() {
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 0, height: 0 });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const scale = entry.contentRect.width / PAGE_WIDTH;
      setFit({ scale, height: scale ? entry.contentRect.height / scale : 0 });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return { box, ...fit };
}

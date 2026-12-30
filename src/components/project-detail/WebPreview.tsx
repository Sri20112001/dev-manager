import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ExternalLink, Loader2, RefreshCw, X } from "../ui/icons";
import { PAGE_WIDTH, useFitPage } from "../../hooks/useFitPage";

interface WebPreviewProps {
  projectId: string;
  port: number | null;
  name: string;
}

export default function WebPreview({ port, name }: WebPreviewProps) {
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [hidden, setHidden] = useState(false);

  const { box, scale, height } = useFitPage();

  if (!port || hidden) return null;

  const url = `http://localhost:${port}`;

  return (
    <section className="rounded-xl border border-outline-variant bg-surface-container-low overflow-hidden flex flex-col shrink-0">
      <div className="flex items-center gap-1 px-4 py-2">
        <h2 className="flex-1 text-[13.5px] font-semibold" title={url}>Preview</h2>
        <button
          onClick={() => invoke("open_url", { url })}
          className="p-1.5 rounded-md text-on-surface-variant hover:text-primary hover:bg-primary/10 transition-colors"
          title="Open in browser"
        >
          <ExternalLink className="w-4 h-4" />
        </button>
        <button
          onClick={() => setRefreshKey((k) => k + 1)}
          className="p-1.5 rounded-md text-on-surface-variant hover:text-primary hover:bg-primary/10 transition-colors"
          title="Reload preview"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
        <button
          onClick={() => setHidden(true)}
          className="p-1.5 rounded-md text-on-surface-variant hover:text-error hover:bg-error/10 transition-colors"
          title="Hide preview"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div ref={box} className="relative h-48 overflow-hidden bg-white">
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-surface-container-lowest">
            <Loader2 className="w-5 h-5 animate-spin text-on-surface-variant" />
          </div>
        )}
        <iframe
          key={refreshKey}
          src={url}
          title={`${name} preview`}
          className="absolute left-0 top-0 origin-top-left border-0"
          style={{ width: PAGE_WIDTH, height, transform: `scale(${scale})` }}
          onLoad={() => setLoading(false)}
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
        />
      </div>
    </section>
  );
}
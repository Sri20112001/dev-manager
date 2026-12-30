import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ExternalLink, Loader2, RefreshCw, MonitorSmartphone, X } from "../ui/icons";

interface WebPreviewProps {
  projectId: string;
  port: number | null;
  name: string;
}

export default function WebPreview({ port, name }: WebPreviewProps) {
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [hidden, setHidden] = useState(false);

  if (!port || hidden) return null;

  const url = `http://localhost:${port}`;

  return (
    <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-low/80 overflow-hidden flex flex-col shrink-0">
      <div className="flex items-center gap-2.5 px-4 py-2.5 border-b border-outline-variant/40">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
          <MonitorSmartphone className="w-4 h-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-label-caps text-xs font-bold tracking-wider text-on-surface">Live Preview</p>
          <p className="font-code-sm text-[11px] text-on-surface-variant truncate">{url}</p>
        </div>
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
      <div className="relative h-64 bg-white">
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-surface-container-lowest">
            <Loader2 className="w-5 h-5 animate-spin text-on-surface-variant" />
          </div>
        )}
        <iframe
          key={refreshKey}
          src={url}
          title={`${name} preview`}
          className="w-full h-full border-0"
          onLoad={() => setLoading(false)}
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
        />
      </div>
    </section>
  );
}
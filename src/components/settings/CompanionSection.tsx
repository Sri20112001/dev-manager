import { useState } from "react";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import type { BridgeActions } from "../../hooks/useBridgeStatus";
import SettingsSection from "./SettingsSection";
import SettingsButton from "./SettingsButton";
import { Cable, Copy, Eye, EyeOff, KeyRound, RefreshCw, Check } from "../ui/icons";

interface CompanionSectionProps {
  bridge: BridgeActions;
  onError: (message: string) => void;
}

const STEPS = [
  "Copy the bridge token below into your clipboard.",
  "Install the DevDock Companion extension in your browser.",
  "Paste the token when the extension first asks for it.",
];

export default function CompanionSection({ bridge, onError }: CompanionSectionProps) {
  const { status, setEnabled, regenerate } = bridge;
  const [showToken, setShowToken] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const isRunning = Boolean(status?.running && status?.enabled);
  const token = status?.token ?? null;

  const handleCopy = async () => {
    if (!token) return;
    try {
      await writeText(token);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (e) {
      onError(`Copy failed: ${e}`);
    }
  };

  const handleRegenerate = async () => {
    setBusy(true);
    try {
      await regenerate();
      setShowToken(true);
    } catch (e) {
      onError(`Regenerate failed: ${e}`);
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async () => {
    setBusy(true);
    try {
      await setEnabled(!(status?.enabled ?? false));
    } catch (e) {
      onError(`Bridge toggle failed: ${e}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsSection
      icon={Cable}
      title="Companion"
      description="Local HTTP bridge that lets a browser extension talk to DevDock on this machine."
      right={
        <span
          className={`flex items-center gap-1.5 px-lg py-1 rounded-full font-label-sm text-label-sm border ${
            isRunning
              ? "text-tertiary border-tertiary/40 bg-tertiary-container/20"
              : "text-on-surface-variant border-outline-variant bg-surface-container-low"
          }`}
        >
          <span className={`w-2 h-2 rounded-full ${isRunning ? "bg-tertiary" : "bg-on-surface-variant/50"}`} />
          {isRunning ? `Active · 127.0.0.1:${status?.port ?? "?"}` : "Offline"}
        </span>
      }
    >
      <div className="flex flex-col gap-md">
        <div className="flex items-center justify-between gap-md py-sm">
          <div>
            <p className="font-body-md text-on-surface font-medium">Enable bridge</p>
            <p className="font-body-sm text-on-surface-variant">
              Start the local companion server (bound to 127.0.0.1 only).
            </p>
          </div>
          <button
            role="switch"
            aria-checked={Boolean(status?.enabled)}
            onClick={handleToggle}
            disabled={busy}
            className={`w-12 h-6 rounded-full transition-colors relative shrink-0 p-0.5 disabled:opacity-50 ${
              status?.enabled ? "bg-primary" : "bg-surface-variant border border-outline-variant"
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                status?.enabled ? "translate-x-6" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        <div className="flex flex-col gap-xs border-t border-outline-variant/30 pt-md">
          <div className="flex items-center gap-xs">
            <KeyRound className="w-4 h-4 text-on-surface-variant" />
            <span className="font-label-caps text-label-caps text-on-surface-variant uppercase tracking-widest">
              Bridge token
            </span>
          </div>
          <div className="flex items-center gap-md">
            <code className="flex-1 min-w-0 truncate font-code-sm text-code-sm bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-md py-2 text-on-surface">
              {token ? (showToken ? token : "•".repeat(32)) : "Unavailable"}
            </code>
            <SettingsButton icon={showToken ? EyeOff : Eye} onClick={() => setShowToken((v) => !v)} disabled={!token}>
              {showToken ? "Hide" : "Show"}
            </SettingsButton>
            <SettingsButton icon={copied ? Check : Copy} onClick={handleCopy} disabled={!token}>
              {copied ? "Copied" : "Copy"}
            </SettingsButton>
            <SettingsButton icon={RefreshCw} onClick={handleRegenerate} disabled={busy}>
              Regenerate
            </SettingsButton>
          </div>
          <p className="font-body-sm text-on-surface-variant">
            Keep this secret. It authorizes any local process to start/stop projects. Regenerating invalidates the
            previous token.
          </p>
        </div>

        <div className="flex flex-col gap-sm border-t border-outline-variant/30 pt-md">
          <span className="font-label-caps text-label-caps text-on-surface-variant uppercase tracking-widest">
            Pairing steps
          </span>
          <ol className="flex flex-col gap-xs">
            {STEPS.map((step, i) => (
              <li key={step} className="flex items-start gap-md font-body-sm text-on-surface-variant">
                <span className="flex items-center justify-center w-5 h-5 rounded-full bg-primary/10 text-primary font-label-sm text-label-sm shrink-0 mt-0.5">
                  {i + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </SettingsSection>
  );
}
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, Save, TriangleAlert } from "../ui/icons";
import type { SettingsMessage } from "../../hooks/useSettingsEditor";

interface SettingsFooterProps {
  saving: boolean;
  isDirty: boolean;
  message: SettingsMessage;
  onSave: () => void;
  onReset: () => void;
}

function StatusIndicator({ saving, isDirty, message }: Pick<SettingsFooterProps, "saving" | "isDirty" | "message">) {
  if (saving)
    return (
      <span className="font-body-sm flex items-center gap-xs text-on-surface-variant">
        <Loader2 className="w-4 h-4 animate-spin" />
        Saving configuration...
      </span>
    );
  if (message)
    return (
      <span
        className={`font-body-sm flex items-center gap-xs ${
          message.type === "error" ? "text-error" : message.type === "info" ? "text-on-surface-variant" : "text-tertiary"
        }`}
      >
        {message.type === "error" ? (
          <AlertCircle className="w-4 h-4" />
        ) : message.type === "info" ? (
          <TriangleAlert className="w-4 h-4" />
        ) : (
          <CheckCircle2 className="w-4 h-4" />
        )}
        {message.text}
      </span>
    );
  if (isDirty)
    return (
      <span className="font-body-sm flex items-center gap-xs text-amber-600 dark:text-amber-400">
        <span className="w-2 h-2 rounded-full bg-amber-400" />
        Unsaved changes
      </span>
    );
  return (
    <span className="font-body-sm flex items-center gap-xs text-on-surface-variant">
      <CheckCircle2 className="w-4 h-4" />
      All changes saved
    </span>
  );
}

export default function SettingsFooter({ saving, isDirty, message, onSave, onReset }: SettingsFooterProps) {
  return (
    <div className="fixed bottom-0 left-[var(--sidebar-width)] right-0 p-md transition-all duration-200 bg-surface/90 backdrop-blur-md border-t border-outline-variant/30 flex items-center justify-end z-20">
      <div className="w-full flex items-center justify-between gap-md px-xs">
        <div className="min-w-0">
          <StatusIndicator saving={saving} isDirty={isDirty} message={message} />
        </div>
        <div className="flex items-center gap-xs">
          {isDirty && (
            <button
              onClick={onReset}
              disabled={saving}
              className="flex items-center gap-xs px-lg py-2 rounded-xl text-label-md font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-all disabled:opacity-50"
            >
              <RefreshCw className="w-[18px] h-[18px]" />
              Reset
            </button>
          )}
          <button
            onClick={onSave}
            disabled={!isDirty || saving}
            className="bg-primary text-on-primary font-label-md text-label-md px-xl py-2.5 rounded-xl hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50 shadow-sm flex items-center gap-xs font-semibold"
          >
            {saving ? (
              <Loader2 className="w-[18px] h-[18px] animate-spin" />
            ) : (
              <Save className="w-[18px] h-[18px]" />
            )}
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}
import { AlertCircle, CheckCircle2, Loader2, Save } from "../ui/icons";

interface SettingsFooterProps {
  saving: boolean;
  message: { type: "error" | "success"; text: string } | null;
  onSave: () => void;
}

export default function SettingsFooter({ saving, message, onSave }: SettingsFooterProps) {
  return (
    <div className="fixed bottom-0 left-0 right-0 p-md bg-surface/90 backdrop-blur-md border-t border-outline-variant/30 flex items-center justify-end z-20">
      <div className="w-full flex items-center justify-between gap-md px-xs">
        <div className="pl-16">
          {message && (
            <span
              className={`font-body-sm flex items-center gap-xs ${
                message.type === "error" ? "text-error" : "text-tertiary"
              }`}
            >
              {message.type === "error" ? (
                <AlertCircle className="w-[18px] h-[18px]" />
              ) : (
                <CheckCircle2 className="w-[18px] h-[18px]" />
              )}
              {message.text}
            </span>
          )}
        </div>
        <button
          onClick={onSave}
          disabled={saving}
          className="bg-primary text-on-primary font-label-md text-label-md px-xl py-2.5 rounded-xl hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50 shadow-sm flex items-center gap-xs font-semibold"
        >
          {saving ? (
            <>
              <Loader2 className="w-[18px] h-[18px] animate-spin" />
              Saving...
            </>
          ) : (
            <>
              <Save className="w-[18px] h-[18px]" />
              Save Preferences
            </>
          )}
        </button>
      </div>
    </div>
  );
}
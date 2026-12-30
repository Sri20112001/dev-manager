import { useEffect, useId, useRef } from "react";
import Button from "./Button";
import { TriangleAlert } from "./icons";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  onConfirm,
  onCancel,
  secondaryLabel,
  onSecondary,
}: ConfirmDialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;
  const titleId = useId();
  const messageId = useId();

  // Take focus while open (starting on Cancel), keep Tab inside, close on
  // Escape, and hand focus back afterwards.
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const buttons = () => [...(panelRef.current?.querySelectorAll("button") ?? [])];
    buttons()[0]?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        cancelRef.current();
      } else if (e.key === "Tab") {
        const all = buttons();
        const index = all.indexOf(document.activeElement as HTMLButtonElement);
        const next = e.shiftKey ? index - 1 : index + 1;
        e.preventDefault();
        all[(next + all.length) % all.length]?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      previous?.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
      onClick={onCancel}
    >
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        className="bg-surface-container-low border border-outline-variant rounded-2xl p-lg w-full max-w-md shadow-xl flex flex-col gap-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-error/10 text-error flex items-center justify-center">
            <TriangleAlert className="w-[22px] h-[22px]" />
          </div>
          <h3 id={titleId} className="font-headline-md text-headline-md text-on-surface">{title}</h3>
        </div>
        <p id={messageId} className="font-body-sm text-body-sm text-on-surface-variant">{message}</p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          {secondaryLabel && (
            <Button variant="outline" onClick={onSecondary}>
              {secondaryLabel}
            </Button>
          )}
          <Button variant="danger" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

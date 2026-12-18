import { useEffect, useId } from "react";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "default";
  onConfirm: () => void;
  onCancel: () => void;
}

/** Diálogo de confirmação no estilo do app (substitui window.confirm em PWAs mobile). */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  tone = "default",
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-bark/45 p-4" onClick={onCancel}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        className="w-full max-w-sm space-y-3 rounded-2xl bg-parchment p-5 shadow-xl ring-1 ring-soil/15"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className="text-lg font-bold text-bark">
          {title}
        </h2>
        {description && (
          <p id={descId} className="text-sm text-soil">
            {description}
          </p>
        )}
        <div className="flex gap-2 pt-1">
          <button
            type="button"
            className="min-h-12 flex-1 rounded-xl bg-cream px-4 font-semibold text-soil ring-1 ring-soil/20 active:scale-95"
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`min-h-12 flex-1 rounded-xl px-4 font-semibold text-cream active:scale-95 ${
              tone === "danger" ? "bg-berry" : "bg-leaf"
            }`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

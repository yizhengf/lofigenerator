"use client";

import { useEffect } from "react";

type ConfirmActionDialogProps = {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "default" | "danger";
  details?: string[];
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmActionDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = "取消",
  tone = "default",
  details = [],
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmActionDialogProps) {
  useEffect(() => {
    if (!open) return;

    function handleKeydown(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) {
        onCancel();
      }
    }

    window.addEventListener("keydown", handleKeydown);
    return () => window.removeEventListener("keydown", handleKeydown);
  }, [busy, onCancel, open]);

  if (!open) return null;

  return (
    <div
      aria-labelledby="confirm-dialog-title"
      aria-modal="true"
      className="dialog-backdrop"
      onClick={() => {
        if (!busy) onCancel();
      }}
      role="dialog"
    >
      <div
        className="dialog-card"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="dialog-copy">
          <span className={`dialog-badge ${tone === "danger" ? "dialog-badge-danger" : ""}`}>操作确认</span>
          <h2 id="confirm-dialog-title">{title}</h2>
          <p>{description}</p>
        </div>

        {details.length ? (
          <div className="dialog-detail-list">
            {details.map((detail) => (
              <div className="dialog-detail-item" key={detail}>
                {detail}
              </div>
            ))}
          </div>
        ) : null}

        <div className="dialog-actions">
          <button className="ghost-button" disabled={busy} onClick={onCancel} type="button">
            {cancelLabel}
          </button>
          <button
            className={tone === "danger" ? "ghost-button ghost-danger" : "primary-button"}
            disabled={busy}
            onClick={onConfirm}
            type="button"
          >
            {busy ? "处理中…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

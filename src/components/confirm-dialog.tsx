"use client";

import type { ReactNode } from "react";

export function ConfirmDialog({
  title,
  children,
  confirmLabel = "Confirm",
  confirmVariant = "primary",
  confirmDisabled = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  children: ReactNode;
  confirmLabel?: string;
  confirmVariant?: "primary" | "danger";
  confirmDisabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="dialog-backdrop">
      <section className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-dialog-title">
        <h2 id="confirm-dialog-title">{title}</h2>
        <div className="muted">{children}</div>
        <div className="row-actions">
          <button type="button" className={`button button-${confirmVariant}`} onClick={onConfirm} disabled={confirmDisabled} autoFocus>{confirmLabel}</button>
          <button type="button" className="button button-secondary" onClick={onCancel}>Cancel</button>
        </div>
      </section>
    </div>
  );
}

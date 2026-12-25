export type ToastKind = "success" | "error";

export function notifyToast(message: string, kind: ToastKind): void {
  window.dispatchEvent(new CustomEvent("rant-toast", { detail: { message, kind } }));
}

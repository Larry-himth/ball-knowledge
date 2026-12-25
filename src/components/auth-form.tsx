"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { notifyToast } from "@/lib/notifications";

export function AuthForm() {
  const [mode, setMode] = useState<"register" | "login">("register");
  const [busy, setBusy] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const router = useRouter();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const payload = {
      displayName: form.get("displayName"),
      pin: form.get("pin"),
      ...(mode === "register" ? { accessCode: form.get("accessCode") } : {}),
    };
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) notifyToast(result.error ?? "Could not sign in.", "error");
      else {
        window.sessionStorage.setItem("rant-auth-feedback", "You’re signed in and ready to vote.");
        window.dispatchEvent(new CustomEvent("rant-session-change", {
          detail: { user: { role: "voter", displayName: result.user.displayName } },
        }));
        router.replace("/categories");
        router.refresh();
      }
    } catch {
      notifyToast("The server could not be reached. Please try again.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <div className="toolbar" role="tablist" aria-label="Account action">
        <button className={`button button-small ${mode === "register" ? "button-primary" : "button-secondary"}`} onClick={() => setMode("register")} role="tab" aria-selected={mode === "register"}>Register</button>
        <button className={`button button-small ${mode === "login" ? "button-primary" : "button-secondary"}`} onClick={() => setMode("login")} role="tab" aria-selected={mode === "login"}>Sign in</button>
      </div>
      <form onSubmit={submit}>
        <div className="field"><label htmlFor="displayName">Display name</label><input id="displayName" name="displayName" className="input" autoComplete="nickname" minLength={2} maxLength={32} required /></div>
        <div className="field"><label htmlFor="pin">Four-digit PIN</label><div className="password-field"><input id="pin" name="pin" className="input" type={showPin ? "text" : "password"} inputMode="numeric" pattern="[0-9]{4}" minLength={4} maxLength={4} autoComplete={mode === "register" ? "new-password" : "current-password"} required /><button type="button" className="password-toggle" aria-pressed={showPin} onClick={() => setShowPin((visible) => !visible)}>{showPin ? "Hide" : "Show"}</button></div></div>
        {mode === "register" && <div className="field"><label htmlFor="accessCode">Group access code</label><input id="accessCode" name="accessCode" className="input" autoComplete="off" required /></div>}
        <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "register" ? "Create my ballot" : "Sign in"}</button>
      </form>
      {mode === "register" && <p className="muted small">Keep your PIN safe; you’ll need it to sign in on another device.</p>}
    </section>
  );
}

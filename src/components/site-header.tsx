"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ToastKind } from "@/lib/notifications";
import { notifyToast } from "@/lib/notifications";

type Theme = "system" | "light" | "dark";
type Viewer = { role: "admin" | "voter"; displayName?: string } | null;
type Toast = { message: string; kind: ToastKind };

export function SiteHeader() {
  const [viewer, setViewer] = useState<Viewer>(null);
  const [theme, setTheme] = useState<Theme>("system");
  const [toast, setToast] = useState<Toast | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const sessionChanged = useRef(false);
  const toastTimer = useRef<number | null>(null);
  const router = useRouter();

  useEffect(() => {
    setTheme((localStorage.getItem("rant-awards-theme") as Theme) || "system");
    const updateSession = (event: Event) => {
      const detail = (event as CustomEvent<{ user: Viewer }>).detail;
      sessionChanged.current = true;
      setViewer(detail.user);
      setSessionLoaded(true);
    };
    window.addEventListener("rant-session-change", updateSession);
    const showToast = (event: Event) => {
      const { message, kind } = (event as CustomEvent<Toast>).detail;
      setToast({ message, kind });
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), 5000);
    };
    window.addEventListener("rant-toast", showToast);
    fetch("/api/session")
      .then((response) => response.json())
      .then((data) => {
        if (!sessionChanged.current) setViewer(data.user);
      })
      .catch(() => {
        if (!sessionChanged.current) setViewer(null);
      })
      .finally(() => setSessionLoaded(true));
    return () => {
      window.removeEventListener("rant-session-change", updateSession);
      window.removeEventListener("rant-toast", showToast);
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
  }, []);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-color-scheme: dark)");
    const updateSystemTheme = () => {
      if (theme === "system") document.documentElement.dataset.theme = preference.matches ? "dark" : "light";
    };
    preference.addEventListener("change", updateSystemTheme);
    return () => preference.removeEventListener("change", updateSystemTheme);
  }, [theme]);

  function changeTheme(value: Theme) {
    setTheme(value);
    localStorage.setItem("rant-awards-theme", value);
    const dark = value === "dark" || (value === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }

  async function signOut() {
    try {
      const isAdmin = viewer?.role === "admin";
      const endpoint = isAdmin ? "/api/admin/logout" : "/api/auth/logout";
      const response = await fetch(endpoint, { method: "POST" });
      if (!response.ok) throw new Error("Sign out could not be completed.");
      setViewer(null);
      window.dispatchEvent(new CustomEvent("rant-session-change", { detail: { user: null } }));
      notifyToast("You’ve signed out.", "success");
      router.replace(isAdmin ? "/control-room" : "/login");
    } catch (error) {
      notifyToast(error instanceof Error ? error.message : "Sign out could not be completed.", "error");
    }
  }

  return (
    <>
    <header className="topbar">
      <div className="page-shell topbar-inner">
        <Link href="/" className="brand" aria-label="Rant Awards home">
          <span className="brand-mark" aria-hidden="true">0%</span>
          <span>RANT AWARDS</span>
        </Link>
        <nav className="nav-links" aria-label="Main navigation">
          <Link href="/categories">Ballot</Link>
          <Link href="/results">Results</Link>
          {sessionLoaded && (viewer
            ? <>
                {viewer.role === "admin" && <Link href="/control-room">Admin dashboard</Link>}
                <details className="account-menu">
                  <summary>{viewer.role === "admin" ? "Admin" : viewer.displayName}</summary>
                  <div className="account-menu-dropdown">
                    <button type="button" onClick={() => void signOut()}>Sign out</button>
                  </div>
                </details>
              </>
            : <Link href="/login">Join / sign in</Link>)}
          <label className="sr-only" htmlFor="theme-choice">Color theme</label>
          <select id="theme-choice" className="theme-select" value={theme} onChange={(event) => changeTheme(event.target.value as Theme)}>
            <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
          </select>
        </nav>
      </div>
    </header>
    {toast && <div className={`toast toast-${toast.kind}`} role={toast.kind === "error" ? "alert" : "status"} aria-live={toast.kind === "error" ? "assertive" : "polite"}>
      <span>{toast.message}</span>
      <button type="button" aria-label="Dismiss notification" onClick={() => setToast(null)}>×</button>
    </div>}
    </>
  );
}

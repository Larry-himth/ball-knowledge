"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type Theme = "system" | "light" | "dark";
type Viewer = { role: "admin" | "voter"; displayName?: string } | null;

export function SiteHeader() {
  const [viewer, setViewer] = useState<Viewer>(null);
  const [theme, setTheme] = useState<Theme>("system");
  const [authMessage, setAuthMessage] = useState("");
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const sessionChanged = useRef(false);

  useEffect(() => {
    setTheme((localStorage.getItem("rant-awards-theme") as Theme) || "system");
    const updateSession = (event: Event) => {
      const detail = (event as CustomEvent<{ user: Viewer }>).detail;
      sessionChanged.current = true;
      setViewer(detail.user);
      setSessionLoaded(true);
    };
    window.addEventListener("rant-session-change", updateSession);
    fetch("/api/session")
      .then((response) => response.json())
      .then((data) => {
        if (!sessionChanged.current) setViewer(data.user);
      })
      .catch(() => {
        if (!sessionChanged.current) setViewer(null);
      })
      .finally(() => setSessionLoaded(true));
    return () => window.removeEventListener("rant-session-change", updateSession);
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
    setAuthMessage("");
    try {
      const endpoint = viewer?.role === "admin" ? "/api/admin/logout" : "/api/auth/logout";
      const response = await fetch(endpoint, { method: "POST" });
      if (!response.ok) throw new Error("Sign out could not be completed.");
      const remainingSession = await fetch("/api/session").then((sessionResponse) => sessionResponse.json());
      setViewer(remainingSession.user);
      window.dispatchEvent(new CustomEvent("rant-session-change", { detail: { user: remainingSession.user } }));
      if (!remainingSession.user) window.location.assign("/login");
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : "Sign out could not be completed.");
    }
  }

  return (
    <header className="topbar">
      <div className="page-shell topbar-inner">
        <Link href="/" className="brand" aria-label="Rant Awards home">
          <span className="brand-mark" aria-hidden="true">0%</span>
          <span>RANT AWARDS</span>
        </Link>
        <nav className="nav-links" aria-label="Main navigation">
          <Link href="/categories">Ballot</Link>
          <Link href="/results">Results</Link>
          {sessionLoaded && (viewer?.role === "admin"
            ? <><Link href="/control-room">Admin</Link><button className="button button-secondary button-small" onClick={() => void signOut()}>Sign out</button></>
            : viewer
              ? <><span>{viewer.displayName}</span><button className="button button-secondary button-small" onClick={() => void signOut()}>Sign out</button></>
              : <Link href="/login">Join / sign in</Link>)}
          <label className="sr-only" htmlFor="theme-choice">Color theme</label>
          <select id="theme-choice" className="theme-select" value={theme} onChange={(event) => changeTheme(event.target.value as Theme)}>
            <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
          </select>
        </nav>
      </div>
      {authMessage && <div className="page-shell small" role="status" style={{ color: "var(--danger)", paddingBottom: 8 }}>{authMessage}</div>}
    </header>
  );
}

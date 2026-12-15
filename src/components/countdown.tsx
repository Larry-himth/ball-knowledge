"use client";

import { useEffect, useState } from "react";

function remaining(target: string | null, now: number): string {
  if (!target) return "Not scheduled yet";
  const seconds = Math.max(0, Math.floor((Date.parse(target) - now) / 1000));
  if (!seconds) return "The moment is here";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${days}d ${hours}h ${minutes}m ${secs}s`;
}

export function Countdown({ target, label }: { target: string | null; label: string }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <div aria-live="polite"><div className="muted small">{label}</div><strong>{now ? remaining(target, now) : "Loading countdown…"}</strong></div>;
}

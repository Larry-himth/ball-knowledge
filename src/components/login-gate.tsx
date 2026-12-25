"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { LoadingSkeleton } from "@/components/loading-skeleton";

export function LoginGate() {
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  useEffect(() => {
    let active = true;
    fetch("/api/session", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Your session could not be checked. Please reload the page.");
        return response.json() as Promise<{ user: { role: "admin" | "voter" } | null }>;
      })
      .then(({ user }) => {
        if (!active) return;
        if (user?.role === "admin") router.replace("/control-room");
        else if (user?.role === "voter") router.replace("/categories");
        else setChecked(true);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(reason instanceof Error ? reason.message : "Your session could not be checked.");
      });
    return () => { active = false; };
  }, [router]);

  if (!checked) return error
    ? <p className="notice notice-error" role="alert">{error}</p>
    : <LoadingSkeleton />;

  return (
    <div style={{ maxWidth: 520, margin: "20px auto" }}>
      <div className="eyebrow">Private group access</div>
      <h1 style={{ fontSize: 38, letterSpacing: "-.05em" }}>Your ballot starts here.</h1>
      <p className="muted">No emails or personal details. Your display name and four-digit PIN are all you need.</p>
      <AuthForm />
    </div>
  );
}

export function LoadingSkeleton({ variant = "content" }: { variant?: "content" | "dashboard" }) {
  return (
    <div className={`skeleton-page ${variant === "dashboard" ? "skeleton-dashboard" : ""}`} role="status" aria-label="Loading page">
      <span className="sr-only">Loading…</span>
      <div className="skeleton-line skeleton-line-short" />
      <div className="skeleton-line skeleton-line-title" />
      <div className="grid grid-two">
        <div className="skeleton-card"><div className="skeleton-line" /><div className="skeleton-line skeleton-line-short" /></div>
        <div className="skeleton-card"><div className="skeleton-line" /><div className="skeleton-line skeleton-line-short" /></div>
        {variant === "dashboard" && <div className="skeleton-card"><div className="skeleton-line" /><div className="skeleton-line skeleton-line-short" /></div>}
      </div>
      <div className="skeleton-card"><div className="skeleton-line" /><div className="skeleton-line" /><div className="skeleton-line skeleton-line-short" /></div>
    </div>
  );
}

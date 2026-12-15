import { AdminPanel } from "@/components/admin-panel";

export default function AdminPage() {
  return (
    <>
      <div className="eyebrow">Event control room</div>
      <h1 style={{ fontSize: "clamp(34px, 8vw, 56px)", letterSpacing: "-.055em", margin: "10px 0" }}>Admin dashboard.</h1>
      <p className="muted">Manage the ballot and event schedule. Voter choices are never displayed here.</p>
      <AdminPanel />
    </>
  );
}

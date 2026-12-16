import { AdminPanel } from "@/components/admin-panel";

export default function ControlRoomPage() {
  return (
    <>
      <div className="eyebrow">Private event control room</div>
      <h1 style={{ fontSize: "clamp(34px, 8vw, 56px)", letterSpacing: "-.055em", margin: "10px 0" }}>Admin dashboard.</h1>
      <p className="muted">Manage the event schedule and ballot here. Voter choices are never displayed.</p>
      <AdminPanel />
    </>
  );
}

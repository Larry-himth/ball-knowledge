import { Ballot } from "@/components/ballot";

export default function CategoriesPage() {
  return (
    <>
      <div className="eyebrow">The official ballot</div>
      <h1 style={{ fontSize: "clamp(34px, 8vw, 56px)", letterSpacing: "-.055em", margin: "10px 0" }}>Cast your picks.</h1>
      <p className="muted">Your ballot is private. No running totals or other voters’ choices are shown.</p>
      <Ballot />
    </>
  );
}

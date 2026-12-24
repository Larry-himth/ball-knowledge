import { Results } from "@/components/results";

export default function ResultsPage() {
  return (
    <>
      <div className="eyebrow">The envelopes</div>
      <h1 style={{ fontSize: "clamp(34px, 8vw, 56px)", letterSpacing: "-.055em", margin: "10px 0" }}>The results.</h1>
      <Results />
    </>
  );
}

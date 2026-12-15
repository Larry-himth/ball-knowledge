import Link from "next/link";
import { Countdown } from "@/components/countdown";
import { db, getSettings, resultsAreRevealed, votingIsOpen } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let eventDetails: { votingDeadline: string | null; revealAt: string | null; revealed: boolean; open: boolean; categoryCount: number } | null = null;
  let errorMessage = "";
  try {
    const settings = await getSettings();
    const { count, error } = await db.from("categories").select("id", { count: "exact", head: true });
    if (error) throw new Error("Unable to load categories.");
    eventDetails = {
      votingDeadline: settings.voting_deadline,
      revealAt: settings.reveal_at,
      revealed: resultsAreRevealed(settings),
      open: votingIsOpen(settings),
      categoryCount: count ?? 0,
    };
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : "Event details could not be loaded.";
  }

  return (
    <>
      <section className="hero">
        <div className="eyebrow">The group chat's finest night</div>
        <h1>0% Ball Knowledge,<br />100% Rant Awards</h1>
        <p>One group. A full season of questionable takes. Cast your ballot, keep your picks private, and gather for the big reveal.</p>
        <div className="hero-actions">
          <Link href={eventDetails?.open ? "/categories" : eventDetails?.revealed ? "/results" : "/login"} className="button button-primary">
            {eventDetails?.open ? "Cast your ballot" : eventDetails?.revealed ? "See the winners" : "Join the awards"}
          </Link>
          <Link href="/results" className="button button-secondary">Results & recap</Link>
        </div>
      </section>
      {eventDetails
        ? <section className="grid grid-two" style={{ marginTop: 18 }}>
            <div className="card"><Countdown target={eventDetails.votingDeadline} label={eventDetails.open ? "Voting closes in · EAT (UTC+3)" : "Voting deadline · EAT (UTC+3)"} /></div>
            <div className="card"><Countdown target={eventDetails.revealAt} label={eventDetails.revealed ? "Results are revealed · EAT (UTC+3)" : "The envelope opens in · EAT (UTC+3)"} /></div>
          </section>
        : <p className="notice notice-error" role="alert">{errorMessage}</p>}
      <div className="section-heading">
        <div><h2>The ballot</h2><p className="muted small">Categories and nominee picks stay private until reveal.</p></div>
        <span className="muted small">{eventDetails?.categoryCount ?? "—"} categories</span>
      </div>
      <section className="grid grid-two">
        <div className="card"><h3>One vote per category</h3><p className="muted small">Pick your nominee in every category. If changes are allowed, you can update your choice before voting closes.</p></div>
        <div className="card"><h3>Then, the ceremony</h3><p className="muted small">No live tally. No spoilers. The results unlock at the scheduled reveal, one envelope at a time.</p></div>
      </section>
    </>
  );
}

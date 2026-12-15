import { NextResponse } from "next/server";
import { getSettings, resultsAreRevealed, votingIsOpen } from "@/lib/db";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const settings = await getSettings();
  return NextResponse.json({
    title: "0% Ball Knowledge, 100% Rant Awards",
    votingDeadline: settings.voting_deadline,
    revealAt: settings.reveal_at,
    votingOpen: votingIsOpen(settings),
    resultsRevealed: resultsAreRevealed(settings),
  }, { headers: { "Cache-Control": "no-store" } });
}

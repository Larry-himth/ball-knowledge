import { NextResponse } from "next/server";
import { db, getSettings, resultsAreRevealed } from "@/lib/db";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const settings = await getSettings();
  if (!resultsAreRevealed(settings)) {
    return NextResponse.json({ error: "Results are still under wraps." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  const [{ data: categories, error: categoryError }, { data: voteRows, error: voteError }, { count: registered, error: userError }] =
    await Promise.all([
      db.from("categories").select("id,title,description,sort_order,nominees(id,name,photo_url,citation)").order("sort_order"),
      db.from("votes").select("category_id,nominee_id,user_id"),
      db.from("users").select("id", { count: "exact", head: true }),
    ]);
  if (categoryError || voteError || userError) {
    return NextResponse.json({ error: "Results could not be loaded." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }

  const votes = voteRows ?? [];
  const categoryResults = (categories ?? []).map((category) => {
    const categoryVotes = votes.filter((vote) => vote.category_id === category.id);
    const counts = new Map<string, number>();
    for (const vote of categoryVotes) counts.set(vote.nominee_id, (counts.get(vote.nominee_id) ?? 0) + 1);
    const nominees = category.nominees.map((nominee) => ({
      ...nominee,
      votes: counts.get(nominee.id) ?? 0,
      percentage: categoryVotes.length ? Math.round(((counts.get(nominee.id) ?? 0) / categoryVotes.length) * 1000) / 10 : 0,
    })).sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name));
    const top = nominees[0]?.votes ?? 0;
    const winners = nominees.filter((nominee) => nominee.votes === top && top > 0);
    let place = 0;
    let previousVotes: number | null = null;
    const rankedNominees = nominees.map((nominee, index) => {
      if (nominee.votes !== previousVotes) place = index + 1;
      previousVotes = nominee.votes;
      return {
        ...nominee,
        place,
        tied: nominee.votes > 0 && nominees.filter((other) => other.votes === nominee.votes).length > 1,
        winner: nominee.votes === top && top > 0,
      };
    });
    return {
      id: category.id,
      title: category.title,
      description: category.description,
      totalVotes: categoryVotes.length,
      tied: winners.length > 1,
      nominees: rankedNominees,
      winners: rankedNominees.filter((nominee) => nominee.winner),
    };
  });
  const topWinner = categoryResults.flatMap((category) => category.winners.map((winner) => ({
    categoryTitle: category.title,
    nomineeName: winner.name,
    percentage: winner.percentage,
    tied: category.tied,
  }))).sort((a, b) => b.percentage - a.percentage)[0] ?? null;
  const races = categoryResults.filter((category) => category.nominees.length > 1 && category.totalVotes > 0)
    .map((category) => ({
      title: category.title,
      margin: category.nominees[0].votes - category.nominees[1].votes,
      totalVotes: category.totalVotes,
    }))
    .sort((a, b) => a.margin - b.margin);

  return NextResponse.json({
    categories: categoryResults,
    stats: {
      registeredVoters: registered ?? 0,
      participatingVoters: new Set(votes.map((vote) => vote.user_id)).size,
      mostDominantWinner: topWinner,
      closestRace: races[0] ?? null,
    },
    revealedAt: settings.reveal_at,
    ceremonyAudio: {
      musicUrl: settings.ceremony_music_url,
      drumRollUrl: settings.ceremony_drum_roll_url,
      winnerSoundUrl: settings.ceremony_winner_sound_url,
    },
  }, { headers: { "Cache-Control": "no-store" } });
}

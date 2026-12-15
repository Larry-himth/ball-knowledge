import { NextResponse } from "next/server";
import { db, getSettings, votingIsOpen } from "@/lib/db";
import { getSession } from "@/lib/security";
import { type NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const { data, error } = await db.from("categories")
    .select("id,title,description,sort_order,nominees(id,name,photo_url,citation)")
    .order("sort_order");
  if (error) return NextResponse.json({ error: "Categories are temporarily unavailable." }, { status: 500 });

  const session = await getSession(request);
  let myVotes: { categoryId: string; nomineeId: string }[] = [];
  if (session?.role === "voter") {
    const { data: votes, error: voteError } = await db.from("votes")
      .select("category_id,nominee_id")
      .eq("user_id", session.userId);
    if (voteError) return NextResponse.json({ error: "Your ballot could not be loaded." }, { status: 500 });
    myVotes = (votes ?? []).map((vote) => ({ categoryId: vote.category_id, nomineeId: vote.nominee_id }));
  }

  const settings = await getSettings();
  return NextResponse.json({
    categories: data ?? [],
    myVotes,
    votingOpen: votingIsOpen(settings),
    allowVoteChanges: settings.allow_vote_changes,
    deadline: settings.voting_deadline,
  });
}

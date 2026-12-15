import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiError, parseJson, protectWrite, requireSession } from "@/lib/http";
import { db, getSettings, votingIsOpen } from "@/lib/db";

const schema = z.object({ categoryId: z.string().uuid(), nomineeId: z.string().uuid() });

export async function POST(request: NextRequest) {
  const blocked = await protectWrite(request, "vote", 30);
  if (blocked) return blocked;
  const auth = await requireSession(request, "voter");
  if ("response" in auth) return auth.response;
  const input = await parseJson(request, schema);
  if (!input) return apiError("Choose a valid nominee.");

  const settings = await getSettings();
  if (!votingIsOpen(settings)) return apiError("Voting is closed.", 403);

  const { data: nominee, error: nomineeError } = await db.from("nominees")
    .select("id")
    .eq("id", input.nomineeId)
    .eq("category_id", input.categoryId)
    .maybeSingle();
  if (nomineeError || !nominee) return apiError("That nominee is not in this category.", 400);

  const { data: existing, error: existingError } = await db.from("votes")
    .select("id")
    .eq("user_id", auth.session.userId)
    .eq("category_id", input.categoryId)
    .maybeSingle();
  if (existingError) return apiError("Your ballot could not be checked.", 500);
  if (existing && !settings.allow_vote_changes) return apiError("Your vote is already locked for this category.", 409);

  const { error } = await db.from("votes").upsert({
    user_id: auth.session.userId,
    category_id: input.categoryId,
    nominee_id: input.nomineeId,
  }, { onConflict: "user_id,category_id" });
  if (error?.message.includes("Voting is closed")) return apiError("Voting is closed.", 403);
  if (error?.message.includes("Vote changes are disabled")) return apiError("Your vote is already locked for this category.", 409);
  if (error) return apiError("Your vote could not be saved.", 500);
  return NextResponse.json({ ok: true });
}

import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { apiError, parseJson, protectWrite, requireSession } from "@/lib/http";
import { db, getSettings } from "@/lib/db";
import { isDirectAudioUrl } from "@/lib/audio";

const schema = z.object({
  groupAccessCode: z.string().trim().min(4).max(80).optional(),
  votingDeadline: z.string().datetime({ offset: true }).nullable().optional(),
  revealAt: z.string().datetime({ offset: true }).nullable().optional(),
  ceremonyMusicTracks: z.array(z.string().trim().url().max(1000)).max(30).optional(),
  ceremonyDrumRollUrl: z.string().trim().url().max(1000).nullable().optional(),
  ceremonyWinnerSoundUrl: z.string().trim().url().max(1000).nullable().optional(),
  allowVoteChanges: z.boolean().optional(),
  votingOpenOverride: z.boolean().nullable().optional(),
  revealOverride: z.boolean().nullable().optional(),
}).refine((value) => Object.keys(value).length > 0)
  .refine((value) => [
    ...(value.ceremonyMusicTracks ?? []),
    value.ceremonyDrumRollUrl,
    value.ceremonyWinnerSoundUrl,
  ].filter((url): url is string => url !== undefined && url !== null)
    .every(isDirectAudioUrl), {
    message: "Use direct HTTPS links to audio files (MP3, M4A, AAC, WAV, OGG, OPUS, or WebM).",
  });

export async function GET(request: NextRequest) {
  const auth = await requireSession(request, "admin");
  if ("response" in auth) return auth.response;
  const settings = await getSettings();
  return NextResponse.json({
    votingDeadline: settings.voting_deadline,
    revealAt: settings.reveal_at,
    allowVoteChanges: settings.allow_vote_changes,
    votingOpenOverride: settings.voting_open_override,
    revealOverride: settings.reveal_override,
    ceremonyMusicTracks: settings.ceremony_music_tracks ?? [],
    ceremonyDrumRollUrl: settings.ceremony_drum_roll_url,
    ceremonyWinnerSoundUrl: settings.ceremony_winner_sound_url,
    hasGroupAccessCode: Boolean(settings.group_access_code_hash),
  });
}

export async function PATCH(request: NextRequest) {
  const blocked = await protectWrite(request, "admin-settings");
  if (blocked) return blocked;
  const auth = await requireSession(request, "admin");
  if ("response" in auth) return auth.response;
  const input = await parseJson(request, schema);
  if (!input) return apiError("Settings are invalid or empty.");

  const current = await getSettings();
  const votingDeadline = input.votingDeadline === undefined ? current.voting_deadline : input.votingDeadline;
  const revealAt = input.revealAt === undefined ? current.reveal_at : input.revealAt;
  if (votingDeadline && revealAt && Date.parse(revealAt) <= Date.parse(votingDeadline)) {
    return apiError("The results reveal must be scheduled after the voting deadline.");
  }

  const update: Record<string, unknown> = {};
  if (input.groupAccessCode !== undefined) update.group_access_code_hash = await bcrypt.hash(input.groupAccessCode, 12);
  if (input.votingDeadline !== undefined) update.voting_deadline = input.votingDeadline;
  if (input.revealAt !== undefined) update.reveal_at = input.revealAt;
  if (input.allowVoteChanges !== undefined) update.allow_vote_changes = input.allowVoteChanges;
  if (input.votingOpenOverride !== undefined) update.voting_open_override = input.votingOpenOverride;
  if (input.revealOverride !== undefined) update.reveal_override = input.revealOverride;
  if (input.ceremonyMusicTracks !== undefined) update.ceremony_music_tracks = input.ceremonyMusicTracks;
  if (input.ceremonyDrumRollUrl !== undefined) update.ceremony_drum_roll_url = input.ceremonyDrumRollUrl;
  if (input.ceremonyWinnerSoundUrl !== undefined) update.ceremony_winner_sound_url = input.ceremonyWinnerSoundUrl;

  const { error } = await db.from("settings").update(update).eq("id", 1);
  if (error) return apiError("Settings could not be saved.", 500);
  return NextResponse.json({ ok: true });
}

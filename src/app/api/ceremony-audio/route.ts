import { NextResponse, type NextRequest } from "next/server";
import { requireSession } from "@/lib/http";
import { db, getSettings } from "@/lib/db";
import { isDirectAudioUrl } from "@/lib/audio";

const BUCKET = "rant-ceremony-audio";

async function playableUrl(value: string | null): Promise<string | null> {
  if (!value || !isDirectAudioUrl(value)) return null;
  const projectUrl = process.env.SUPABASE_URL;
  if (!projectUrl) return value;
  const project = new URL(projectUrl);
  const candidate = new URL(value);
  const bucketPrefix = `${project.pathname.replace(/\/$/, "")}/storage/v1/object/public/${BUCKET}/`;
  if (candidate.origin !== project.origin || !candidate.pathname.startsWith(bucketPrefix)) return value;

  const objectPath = decodeURIComponent(candidate.pathname.slice(bucketPrefix.length));
  const { data, error } = await db.storage.from(BUCKET).createSignedUrl(objectPath, 60 * 60 * 24);
  if (error) throw new Error("Unable to create a private audio playback URL.");
  return data.signedUrl;
}

export async function GET(request: NextRequest) {
  const auth = await requireSession(request, "voter");
  if ("response" in auth) return auth.response;

  const settings = await getSettings();
  const { data: categories, error } = await db.from("categories").select("id,music_url");
  if (error) throw new Error("Category music could not be loaded.");
  return NextResponse.json({
    tracks: await Promise.all((settings.ceremony_music_tracks ?? []).map(playableUrl))
      .then((urls) => urls.filter((url): url is string => url !== null)),
    categoryTracks: Object.fromEntries(await Promise.all((categories ?? [])
      .filter((category) => category.music_url)
      .map(async (category) => [category.id, await playableUrl(category.music_url)] as const))
      .then((entries) => entries.filter((entry): entry is readonly [string, string] => entry[1] !== null))),
    drumRollUrl: await playableUrl(settings.ceremony_drum_roll_url),
    winnerSoundUrl: await playableUrl(settings.ceremony_winner_sound_url),
  }, { headers: { "Cache-Control": "no-store" } });
}

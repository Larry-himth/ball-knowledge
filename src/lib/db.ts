import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export class DatabaseConfigurationError extends Error {}

let client: SupabaseClient | undefined;

function getClient(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const serverKey = process.env.SUPABASE_SERVER_KEY;
  if (!url || !serverKey) {
    throw new DatabaseConfigurationError(
      "Missing Supabase server credentials. Set SUPABASE_URL and SUPABASE_SERVER_KEY in .env.local. Use a server-side service-role or secret key, never a publishable key.",
    );
  }
  client = createClient(url, serverKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return client;
}

export const db = new Proxy({} as SupabaseClient, {
  get(_target, property) {
    const activeClient = getClient();
    const value = Reflect.get(activeClient, property, activeClient) as unknown;
    return typeof value === "function" ? value.bind(activeClient) : value;
  },
});

export type Settings = {
  id: 1;
  group_access_code_hash: string | null;
  voting_deadline: string | null;
  reveal_at: string | null;
  allow_vote_changes: boolean;
  voting_open_override: boolean | null;
  reveal_override: boolean | null;
  ceremony_music_url: string | null;
  ceremony_music_tracks: string[];
  ceremony_drum_roll_url: string | null;
  ceremony_winner_sound_url: string | null;
};

export async function getSettings(): Promise<Settings> {
  const { data, error } = await db.from("settings").select("*").eq("id", 1).single();
  if (error || !data) throw new Error("Unable to load event settings.");
  return data as Settings;
}

export function votingIsOpen(settings: Settings, now = Date.now()): boolean {
  if (settings.voting_open_override !== null) return settings.voting_open_override;
  return Boolean(settings.voting_deadline && now < Date.parse(settings.voting_deadline));
}

export function resultsAreRevealed(settings: Settings, now = Date.now()): boolean {
  if (settings.reveal_override !== null) return settings.reveal_override;
  return Boolean(settings.reveal_at && now >= Date.parse(settings.reveal_at));
}

import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export class DatabaseConfigurationError extends Error {}

let client: SupabaseClient | undefined;

function getClient(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serverKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !serverKey) {
    throw new DatabaseConfigurationError(
      "Missing Supabase server credentials. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local. A publishable key cannot replace the server key.",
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

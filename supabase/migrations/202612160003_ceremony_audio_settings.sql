alter table public.settings
  add column if not exists ceremony_music_url text,
  add column if not exists ceremony_drum_roll_url text,
  add column if not exists ceremony_winner_sound_url text;

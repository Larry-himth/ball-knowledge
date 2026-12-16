alter table public.settings
  add column if not exists ceremony_music_tracks jsonb not null default '[]'::jsonb;

update public.settings
set ceremony_music_tracks = case
  when ceremony_music_url ~* '\.(mp3|m4a|aac|wav|ogg|oga|opus|webm|mp4)(\?.*)?$'
    then jsonb_build_array(ceremony_music_url)
  else '[]'::jsonb
end,
ceremony_music_url = null,
ceremony_drum_roll_url = case
  when ceremony_drum_roll_url ~* '\.(mp3|m4a|aac|wav|ogg|oga|opus|webm|mp4)(\?.*)?$'
    then ceremony_drum_roll_url
  else null
end,
ceremony_winner_sound_url = case
  when ceremony_winner_sound_url ~* '\.(mp3|m4a|aac|wav|ogg|oga|opus|webm|mp4)(\?.*)?$'
    then ceremony_winner_sound_url
  else null
end
where id = 1;

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'rant-ceremony-audio',
  'rant-ceremony-audio',
  false,
  4194304,
  array['audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/webm', 'audio/opus']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create extension if not exists pgcrypto;

create table public.users (
  id uuid primary key default gen_random_uuid(),
  display_name text not null,
  display_name_key text generated always as (lower(btrim(display_name))) stored,
  pin_hash text not null,
  created_at timestamptz not null default now()
);

create unique index users_display_name_ci_unique
  on public.users (display_name_key);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.nominees (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  name text not null,
  photo_url text,
  citation text not null default '',
  created_at timestamptz not null default now(),
  constraint nominees_id_category_unique unique (id, category_id)
);

create table public.votes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  nominee_id uuid not null,
  created_at timestamptz not null default now(),
  constraint votes_one_per_user_category unique (user_id, category_id),
  constraint votes_nominee_matches_category
    foreign key (nominee_id, category_id)
    references public.nominees(id, category_id) on delete cascade
);

create index votes_category_idx on public.votes(category_id);
create index votes_nominee_idx on public.votes(nominee_id);

create table public.settings (
  id integer primary key check (id = 1),
  group_access_code_hash text,
  voting_deadline timestamptz,
  reveal_at timestamptz,
  allow_vote_changes boolean not null default true,
  voting_open_override boolean,
  reveal_override boolean,
  updated_at timestamptz not null default now()
);

insert into public.settings (id) values (1) on conflict (id) do nothing;

create table public.rate_limits (
  bucket text primary key,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0)
);

create or replace function public.consume_rate_limit(
  p_bucket text,
  p_window_seconds integer,
  p_max_requests integer
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  allowed boolean;
begin
  delete from public.rate_limits
  where window_started_at < now() - interval '1 day';

  insert into public.rate_limits (bucket, window_started_at, request_count)
  values (p_bucket, now(), 1)
  on conflict (bucket) do update
  set window_started_at = case
        when public.rate_limits.window_started_at <= now() - make_interval(secs => p_window_seconds)
          then now()
        else public.rate_limits.window_started_at
      end,
      request_count = case
        when public.rate_limits.window_started_at <= now() - make_interval(secs => p_window_seconds)
          then 1
        else public.rate_limits.request_count + 1
      end
  returning request_count <= p_max_requests into allowed;

  return allowed;
end;
$$;

create or replace function public.reorder_categories(p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if cardinality(p_ids) is null or cardinality(p_ids) = 0 then
    raise exception 'Category order cannot be empty';
  end if;

  if (select count(distinct id) from unnest(p_ids) as input(id))
      <> cardinality(p_ids)
     or (select count(*) from public.categories) <> cardinality(p_ids)
     or exists (
       select 1 from public.categories c
       where not (c.id = any(p_ids))
     ) then
    raise exception 'Category order must contain every category exactly once';
  end if;

  update public.categories c
  set sort_order = ordered.position
  from unnest(p_ids) with ordinality as ordered(id, position)
  where c.id = ordered.id;
end;
$$;

alter table public.users enable row level security;
alter table public.categories enable row level security;
alter table public.nominees enable row level security;
alter table public.votes enable row level security;
alter table public.settings enable row level security;
alter table public.rate_limits enable row level security;

revoke all on public.users, public.categories, public.nominees, public.votes,
  public.settings, public.rate_limits from anon, authenticated;
revoke all on function public.consume_rate_limit(text, integer, integer) from public, anon, authenticated;
revoke all on function public.reorder_categories(uuid[]) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer) to service_role;
grant execute on function public.reorder_categories(uuid[]) to service_role;
grant all on public.users, public.categories, public.nominees, public.votes,
  public.settings, public.rate_limits to service_role;

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger settings_updated_at
before update on public.settings
for each row execute function public.set_updated_at();

create or replace function public.enforce_vote_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  allow_changes boolean;
  open_override boolean;
  deadline timestamptz;
begin
  select s.allow_vote_changes, s.voting_open_override, s.voting_deadline
    into allow_changes, open_override, deadline
  from public.settings s where s.id = 1;

  if open_override is false
     or (open_override is null and (deadline is null or now() >= deadline)) then
    raise exception 'Voting is closed' using errcode = 'P0001';
  end if;

  if tg_op = 'UPDATE' and not allow_changes then
    raise exception 'Vote changes are disabled' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger votes_enforce_rules
before insert or update on public.votes
for each row execute function public.enforce_vote_rules();

create or replace function public.prevent_deleting_voted_structure()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'categories' and exists (
    select 1 from public.votes v where v.category_id = old.id
  ) then
    raise exception 'Category already has votes' using errcode = 'P0001';
  end if;

  if tg_table_name = 'nominees' and exists (
    select 1 from public.votes v where v.nominee_id = old.id
  ) then
    raise exception 'Nominee already has votes' using errcode = 'P0001';
  end if;

  return old;
end;
$$;

create trigger categories_prevent_voted_delete
before delete on public.categories
for each row execute function public.prevent_deleting_voted_structure();
create trigger nominees_prevent_voted_delete
before delete on public.nominees
for each row execute function public.prevent_deleting_voted_structure();

revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.enforce_vote_rules() from public, anon, authenticated;
revoke all on function public.prevent_deleting_voted_structure() from public, anon, authenticated;
grant execute on function public.set_updated_at() to service_role;
grant execute on function public.enforce_vote_rules() to service_role;
grant execute on function public.prevent_deleting_voted_structure() to service_role;

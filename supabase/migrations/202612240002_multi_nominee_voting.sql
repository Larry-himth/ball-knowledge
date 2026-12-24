alter table public.votes
  drop constraint if exists votes_one_per_user_category;

create unique index if not exists votes_one_per_user_category_nominee_unique
  on public.votes (user_id, category_id, nominee_id);

create or replace function public.save_category_votes(
  p_user_id uuid,
  p_category_id uuid,
  p_nominee_ids uuid[]
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  allow_changes boolean;
  open_override boolean;
  deadline timestamptz;
  valid_nominee_count integer;
begin
  if p_nominee_ids is null
     or cardinality(p_nominee_ids) < 1
     or cardinality(p_nominee_ids) > 100
     or (select count(distinct nominee_id) from unnest(p_nominee_ids) as chosen(nominee_id))
       <> cardinality(p_nominee_ids) then
    raise exception 'Choose one or more unique nominees';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':' || p_category_id::text, 0));

  select count(*) into valid_nominee_count
  from public.nominees n
  where n.category_id = p_category_id
    and n.id = any(p_nominee_ids);
  if valid_nominee_count <> cardinality(p_nominee_ids) then
    raise exception 'One or more nominees are not in this category';
  end if;

  select s.allow_vote_changes, s.voting_open_override, s.voting_deadline
    into allow_changes, open_override, deadline
  from public.settings s
  where s.id = 1;

  if open_override is false
     or (open_override is null and (deadline is null or now() >= deadline)) then
    raise exception 'Voting is closed';
  end if;

  if not allow_changes and exists (
    select 1
    from public.votes v
    where v.user_id = p_user_id
      and v.category_id = p_category_id
  ) then
    raise exception 'Vote changes are disabled';
  end if;

  delete from public.votes
  where user_id = p_user_id
    and category_id = p_category_id;

  insert into public.votes (user_id, category_id, nominee_id)
  select p_user_id, p_category_id, chosen.nominee_id
  from unnest(p_nominee_ids) as chosen(nominee_id);
end;
$$;

revoke all on function public.save_category_votes(uuid, uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.save_category_votes(uuid, uuid, uuid[]) to service_role;

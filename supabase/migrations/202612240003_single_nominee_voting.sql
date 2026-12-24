with ranked_votes as (
  select
    id,
    row_number() over (
      partition by user_id, category_id
      order by created_at, id
    ) as position
  from public.votes
)
delete from public.votes v
using ranked_votes r
where v.id = r.id
  and r.position > 1;

drop index if exists public.votes_one_per_user_category_nominee_unique;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.votes'::regclass
      and conname = 'votes_one_per_user_category'
  ) then
    alter table public.votes
      add constraint votes_one_per_user_category unique (user_id, category_id);
  end if;
end;
$$;

drop function if exists public.save_category_votes(uuid, uuid, uuid[]);

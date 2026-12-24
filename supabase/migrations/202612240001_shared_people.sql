create table if not exists public.people (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  photo_url text,
  created_at timestamptz not null default now()
);

create unique index if not exists people_name_ci_unique
  on public.people (lower(btrim(name)));

alter table public.nominees
  add column if not exists person_id uuid references public.people(id) on delete cascade;

insert into public.people (name, photo_url)
select distinct on (lower(btrim(name)))
  btrim(name),
  photo_url
from public.nominees
order by lower(btrim(name)), (photo_url is null), created_at, id
on conflict do nothing;

update public.nominees n
set person_id = p.id,
    name = p.name,
    photo_url = p.photo_url
from public.people p
where lower(btrim(n.name)) = lower(btrim(p.name));

with ranked as (
  select
    id,
    category_id,
    first_value(id) over (
      partition by category_id, person_id
      order by created_at, id
    ) as keep_id,
    row_number() over (
      partition by category_id, person_id
      order by created_at, id
    ) as position
  from public.nominees
)
update public.votes v
set nominee_id = ranked.keep_id
from ranked
where ranked.position > 1
  and v.nominee_id = ranked.id
  and v.category_id = ranked.category_id;

with ranked as (
  select
    id,
    row_number() over (
      partition by category_id, person_id
      order by created_at, id
    ) as position
  from public.nominees
)
delete from public.nominees n
using ranked
where n.id = ranked.id
  and ranked.position > 1;

insert into public.nominees (category_id, person_id, name, photo_url, citation)
select c.id, p.id, p.name, p.photo_url, ''
from public.categories c
cross join public.people p
where not exists (
  select 1
  from public.nominees n
  where n.category_id = c.id
    and n.person_id = p.id
);

alter table public.nominees
  alter column person_id set not null;

create unique index if not exists nominees_category_person_unique
  on public.nominees (category_id, person_id);

alter table public.people enable row level security;
revoke all on public.people from anon, authenticated;
grant all on public.people to service_role;

create or replace function public.add_people_to_new_category()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.nominees (category_id, person_id, name, photo_url, citation)
  select new.id, p.id, p.name, p.photo_url, ''
  from public.people p;
  return new;
end;
$$;

drop trigger if exists categories_add_existing_people on public.categories;
create trigger categories_add_existing_people
after insert on public.categories
for each row execute function public.add_people_to_new_category();

create or replace function public.add_person_to_all_categories()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.nominees (category_id, person_id, name, photo_url, citation)
  select c.id, new.id, new.name, new.photo_url, ''
  from public.categories c;
  return new;
end;
$$;

drop trigger if exists people_add_to_all_categories on public.people;
create trigger people_add_to_all_categories
after insert on public.people
for each row execute function public.add_person_to_all_categories();

create or replace function public.sync_person_to_nominees()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.nominees
  set name = new.name, photo_url = new.photo_url
  where person_id = new.id;
  return new;
end;
$$;

drop trigger if exists people_sync_nominees on public.people;
create trigger people_sync_nominees
after update of name, photo_url on public.people
for each row execute function public.sync_person_to_nominees();

revoke all on function public.add_people_to_new_category() from public, anon, authenticated;
revoke all on function public.add_person_to_all_categories() from public, anon, authenticated;
revoke all on function public.sync_person_to_nominees() from public, anon, authenticated;
grant execute on function public.add_people_to_new_category() to service_role;
grant execute on function public.add_person_to_all_categories() to service_role;
grant execute on function public.sync_person_to_nominees() to service_role;

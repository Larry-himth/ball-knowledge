insert into public.categories (id, title, description, sort_order)
values
  ('00000000-0000-4000-8000-000000000001', 'Rant of the Year', 'For the most committed speech of the season.', 0),
  ('00000000-0000-4000-8000-000000000002', 'Worst Take', 'A take that aged like warm milk.', 1),
  ('00000000-0000-4000-8000-000000000003', 'Biggest Bottler', 'So close, and yet so spectacularly not.', 2)
on conflict (id) do nothing;

insert into public.people (id, name)
values
  ('00000000-0000-4000-8000-000000000101', 'Sample Nominee A'),
  ('00000000-0000-4000-8000-000000000102', 'Sample Nominee B'),
  ('00000000-0000-4000-8000-000000000103', 'Sample Nominee C'),
  ('00000000-0000-4000-8000-000000000104', 'Sample Nominee D'),
  ('00000000-0000-4000-8000-000000000105', 'Sample Nominee E'),
  ('00000000-0000-4000-8000-000000000106', 'Sample Nominee F')
on conflict (id) do nothing;

insert into public.categories (id, title, description, sort_order)
values
  ('00000000-0000-4000-8000-000000000001', 'Rant of the Year', 'For the most committed speech of the season.', 0),
  ('00000000-0000-4000-8000-000000000002', 'Worst Take', 'A take that aged like warm milk.', 1),
  ('00000000-0000-4000-8000-000000000003', 'Biggest Bottler', 'So close, and yet so spectacularly not.', 2)
on conflict (id) do nothing;

insert into public.nominees (id, category_id, name, citation)
values
  ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000001', 'Sample Nominee A', 'A truly unforgettable group-chat monologue.'),
  ('00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000001', 'Sample Nominee B', 'The receipts were presented with confidence.'),
  ('00000000-0000-4000-8000-000000000021', '00000000-0000-4000-8000-000000000002', 'Sample Nominee C', 'Bold prediction. Questionable evidence.'),
  ('00000000-0000-4000-8000-000000000022', '00000000-0000-4000-8000-000000000002', 'Sample Nominee D', 'A hill they were very willing to die on.'),
  ('00000000-0000-4000-8000-000000000031', '00000000-0000-4000-8000-000000000003', 'Sample Nominee E', 'The finish line was right there.'),
  ('00000000-0000-4000-8000-000000000032', '00000000-0000-4000-8000-000000000003', 'Sample Nominee F', 'A late-game twist nobody asked for.')
on conflict (id) do nothing;

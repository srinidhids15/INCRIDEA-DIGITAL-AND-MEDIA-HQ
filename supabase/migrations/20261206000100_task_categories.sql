-- Default task categories per committee. Heads can rename, reorder, add or deactivate them in the app.
insert into public.task_categories (committee_id, name, sort_order)
select c.id, v.name, v.ord
from (values
  ('smc', 'Reel creation', 1), ('smc', 'Reel editing', 2), ('smc', 'Content planning', 3),
  ('smc', 'Script writing', 4), ('smc', 'Caption writing', 5), ('smc', 'Instagram stories', 6),
  ('smc', 'Social media publishing', 7), ('smc', 'Trend research', 8), ('smc', 'Content strategy', 9),
  ('media', 'Photography', 1), ('media', 'Videography', 2), ('media', 'Photo editing', 3),
  ('media', 'Video editing', 4), ('media', 'Colour grading', 5), ('media', 'Aftermovie production', 6),
  ('media', 'Interview recording', 7), ('media', 'Footage organisation', 8),
  ('digital', 'Poster design', 1), ('digital', 'Graphic design', 2), ('digital', 'Social media creatives', 3),
  ('digital', 'Event branding', 4), ('digital', 'Typography', 5), ('digital', 'Illustration', 6),
  ('digital', 'Motion graphics', 7), ('digital', 'Presentation design', 8)
) v(slug, name, ord)
join public.committees c on c.slug = v.slug
on conflict (committee_id, name) do nothing;

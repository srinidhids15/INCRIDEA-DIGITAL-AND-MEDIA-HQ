-- Local/dev seed. Safe to re-run on an empty database (`supabase db reset`).

insert into public.editions (name, year, is_active)
values ('Incridea 2027', 2027, true);

insert into public.committees (slug, name, short_name, color) values
  ('smc',     'Social Media Committee', 'SMC',     '#C2577A'),
  ('media',   'Media Committee',        'Media',   '#B7791F'),
  ('digital', 'Digital Committee',      'Digital', '#3B6FB6');

insert into public.edition_committees (edition_id, committee_id)
select e.id, c.id from public.editions e cross join public.committees c where e.year = 2027;

-- Make yourself super admin after your first sign-in:
--   update public.profiles set is_super_admin = true where email = 'you@college.edu';

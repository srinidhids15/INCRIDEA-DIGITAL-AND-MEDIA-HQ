-- Local/dev seed. Runs after migrations on `supabase db reset`.
-- Everyone here is FICTIONAL (example.com addresses). Never run this against production.
-- Sign in locally as any of them with the email link (Mailpit: http://127.0.0.1:54324).

insert into public.editions (name, year, is_active) values ('Incridea 2027', 2027, true);

insert into public.edition_committees (edition_id, committee_id)
select e.id, c.id from public.editions e cross join public.committees c where e.year = 2027;

-- ───────── helpers (session-local, vanish after the seed) ─────────
create function pg_temp.person(p_email text, p_name text, p_dept text, p_year int, p_section text, p_bio text)
returns uuid language plpgsql as $$
declare v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                          confirmation_token, recovery_token, email_change_token_new, email_change, created_at, updated_at)
  values (v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p_email, now(),
          '{"provider":"email","providers":["email"]}', json_build_object('full_name', p_name), '', '', '', '', now(), now());
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (v_id::text, v_id, json_build_object('sub', v_id::text, 'email', p_email), 'email', now(), now(), now());
  update public.profiles
  set department = p_dept, year_of_study = p_year, section = p_section, bio = p_bio, onboarded_at = now()
  where id = v_id;
  update public.profile_private set phone = '+91 90000 ' || lpad((abs(hashtext(p_email)) % 100000)::text, 5, '0')
  where profile_id = v_id;
  return v_id;
end $$;

create function pg_temp.pid(p_email text) returns uuid language sql as $$
  select id from public.profiles where email = p_email
$$;

create function pg_temp.member_of(p_email text, p_committee text, p_role public.member_role, p_status text default 'active')
returns void language sql as $$
  insert into public.memberships (profile_id, edition_id, committee_id, role, status, joined_on)
  select pg_temp.pid(p_email), e.id, c.id, p_role, p_status, date '2026-11-10'
  from public.editions e, public.committees c where e.is_active and c.slug = p_committee
$$;

create function pg_temp.team(p_committee text, p_name text, p_lead text, p_members text[]) returns void
language plpgsql as $$
declare v_team uuid; v_ed uuid := public.active_edition_id(); v_cm uuid;
begin
  select id into v_cm from public.committees where slug = p_committee;
  insert into public.teams (edition_id, committee_id, name) values (v_ed, v_cm, p_name) returning id into v_team;
  insert into public.team_members (team_id, membership_id, edition_id, committee_id)
  select v_team, m.id, v_ed, v_cm from public.memberships m
  where m.edition_id = v_ed and m.committee_id = v_cm and m.profile_id in (select pg_temp.pid(x) from unnest(p_members) x);
  update public.teams set lead_membership_id = (
    select id from public.memberships where profile_id = pg_temp.pid(p_lead) and edition_id = v_ed and committee_id = v_cm
  ) where id = v_team;
end $$;

-- skills: 'Skill name:level[:flags]' where flags ⊂ {L learning, W wants to learn, P preferred, U unavailable}
create function pg_temp.skills(p_email text, p_items text[]) returns void language plpgsql as $$
declare item text; parts text[];
begin
  foreach item in array p_items loop
    parts := string_to_array(item, ':');
    insert into public.member_skills (profile_id, skill_id, proficiency, is_learning, wants_to_learn, is_preferred, available)
    select pg_temp.pid(p_email), s.id, nullif(parts[2], '')::smallint,
           coalesce(parts[3], '') like '%L%', coalesce(parts[3], '') like '%W%',
           coalesce(parts[3], '') like '%P%', coalesce(parts[3], '') not like '%U%'
    from public.skills s where s.name = parts[1];
    if not found then raise exception 'seed: unknown skill %', parts[1]; end if;
  end loop;
end $$;

create function pg_temp.gear(p_email text, p_name text, p_cat text, p_own text default 'owned', p_avail text default 'available')
returns void language sql as $$
  insert into public.member_equipment (profile_id, name, category, ownership, availability)
  values (pg_temp.pid(p_email), p_name, p_cat, p_own, p_avail)
$$;

create function pg_temp.link(p_email text, p_platform text, p_url text) returns void language sql as $$
  insert into public.portfolio_items (profile_id, kind, platform, url) values (pg_temp.pid(p_email), 'link', p_platform, p_url)
$$;

-- ───────── people ─────────
select pg_temp.person('admin@example.com',      'Riya Menon',       'CSE',  4, 'A', 'Fest tech lead. Keeps the HQ running.');
update public.profiles set is_super_admin = true where email = 'admin@example.com';

-- Social Media
select pg_temp.person('ananya.rao@example.com',     'Ananya Rao',       'ISE',  4, 'B', 'Runs the official handle. Loves a good hook.');
select pg_temp.person('karthik.shetty@example.com', 'Karthik Shetty',   'CSE',  3, 'C', 'Plans the content calendar and chases deadlines.');
select pg_temp.person('meera.pai@example.com',      'Meera Pai',        'ECE',  3, 'A', 'Reels, transitions, and too many CapCut presets.');
select pg_temp.person('nikhil.bhat@example.com',    'Nikhil Bhat',      'AIML', 2, 'B', null);
select pg_temp.person('sneha.kulkarni@example.com', 'Sneha Kulkarni',   'ISE',  2, 'A', 'Caption writer and trend spotter.');
select pg_temp.person('arjun.nayak@example.com',    'Arjun Nayak',      'Mech', 1, 'D', null);
select pg_temp.person('diya.hegde@example.com',     'Diya Hegde',       'CSE',  2, 'C', 'Stories during events, analytics after.');
select pg_temp.person('tanvi.shenoy@example.com',   'Tanvi Shenoy',     'ECE',  1, 'B', null);

-- Media
select pg_temp.person('rohan.kamath@example.com',   'Rohan Kamath',     'Mech', 4, 'A', 'Stage and concert shooter. Aftermovie director.');
select pg_temp.person('ishaan.prabhu@example.com',  'Ishaan Prabhu',    'CSE',  3, 'B', 'Coordinates coverage crews.');
select pg_temp.person('kavya.acharya@example.com',  'Kavya Acharya',    'ECE',  3, 'C', 'Candid and portrait photographer.');
select pg_temp.person('aditya.rao@example.com',     'Aditya Rao',       'Civil',3, 'A', 'Editor and colourist. Premiere and Resolve.');
select pg_temp.person('pooja.mallya@example.com',   'Pooja Mallya',     'ISE',  2, 'B', 'Event photography, Lightroom workflows.');
select pg_temp.person('varun.shetty@example.com',   'Varun Shetty',     'AIML', 2, 'D', 'Gimbal + interviews.');
select pg_temp.person('lakshmi.bhandary@example.com','Lakshmi Bhandary','CSE',  1, 'A', null);
select pg_temp.person('siddharth.kini@example.com', 'Siddharth Kini',   'ECE',  2, 'C', 'Drone pilot (licensed), sound design on the side.');
select pg_temp.person('neha.salian@example.com',    'Neha Salian',      'Mech', 3, 'B', null);

-- Digital
select pg_temp.person('aishwarya.nair@example.com', 'Aishwarya Nair',   'CSE',  4, 'C', 'Owns the event identity this year.');
select pg_temp.person('rahul.suvarna@example.com',  'Rahul Suvarna',    'ISE',  3, 'A', 'Posters, layouts, print files.');
select pg_temp.person('shreya.d@example.com',       'Shreya D',         'AIML', 3, 'B', 'UI/UX and motion. Figma first.');
select pg_temp.person('manish.poojary@example.com', 'Manish Poojary',   'ECE',  2, 'A', null);
select pg_temp.person('harini.kotian@example.com',  'Harini Kotian',    'CSE',  1, 'D', 'Illustration and typography.');
select pg_temp.person('yash.amin@example.com',      'Yash Amin',        'Civil',2, 'C', null);

-- ───────── memberships ─────────
select pg_temp.member_of('ananya.rao@example.com',     'smc', 'head');
select pg_temp.member_of('karthik.shetty@example.com', 'smc', 'coordinator');
select pg_temp.member_of('meera.pai@example.com',      'smc', 'team_leader');
select pg_temp.member_of('nikhil.bhat@example.com',    'smc', 'member');
select pg_temp.member_of('sneha.kulkarni@example.com', 'smc', 'team_leader');
select pg_temp.member_of('arjun.nayak@example.com',    'smc', 'member');
select pg_temp.member_of('diya.hegde@example.com',     'smc', 'member');
select pg_temp.member_of('tanvi.shenoy@example.com',   'smc', 'member', 'inactive');

select pg_temp.member_of('rohan.kamath@example.com',   'media', 'head');
select pg_temp.member_of('ishaan.prabhu@example.com',  'media', 'coordinator');
select pg_temp.member_of('kavya.acharya@example.com',  'media', 'team_leader');
select pg_temp.member_of('aditya.rao@example.com',     'media', 'team_leader');
select pg_temp.member_of('pooja.mallya@example.com',   'media', 'member');
select pg_temp.member_of('varun.shetty@example.com',   'media', 'member');
select pg_temp.member_of('lakshmi.bhandary@example.com','media','member');
select pg_temp.member_of('siddharth.kini@example.com', 'media', 'member');
select pg_temp.member_of('neha.salian@example.com',    'media', 'member');

select pg_temp.member_of('aishwarya.nair@example.com', 'digital', 'head');
select pg_temp.member_of('rahul.suvarna@example.com',  'digital', 'coordinator');
select pg_temp.member_of('shreya.d@example.com',       'digital', 'team_leader');
select pg_temp.member_of('manish.poojary@example.com', 'digital', 'member');
select pg_temp.member_of('harini.kotian@example.com',  'digital', 'member');
select pg_temp.member_of('yash.amin@example.com',      'digital', 'member');
-- Works across committees: Diya also helps Digital with social creatives.
select pg_temp.member_of('diya.hegde@example.com',     'digital', 'member');

-- ───────── teams ─────────
select pg_temp.team('smc', 'Content Team',               'sneha.kulkarni@example.com', array['sneha.kulkarni@example.com','arjun.nayak@example.com','diya.hegde@example.com']);
select pg_temp.team('smc', 'Reel Editing Team',          'meera.pai@example.com',      array['meera.pai@example.com','nikhil.bhat@example.com','arjun.nayak@example.com']);
select pg_temp.team('smc', 'Social Media Operations Team','karthik.shetty@example.com',array['karthik.shetty@example.com','diya.hegde@example.com']);
select pg_temp.team('media', 'Photography Team',   'kavya.acharya@example.com', array['kavya.acharya@example.com','pooja.mallya@example.com','lakshmi.bhandary@example.com']);
select pg_temp.team('media', 'Videography Team',   'ishaan.prabhu@example.com', array['ishaan.prabhu@example.com','varun.shetty@example.com','siddharth.kini@example.com']);
select pg_temp.team('media', 'Video Editing Team', 'aditya.rao@example.com',    array['aditya.rao@example.com','neha.salian@example.com']);
select pg_temp.team('digital', 'Graphic Design Team', 'rahul.suvarna@example.com', array['rahul.suvarna@example.com','manish.poojary@example.com','harini.kotian@example.com']);
select pg_temp.team('digital', 'UI/UX Team',          'shreya.d@example.com',     array['shreya.d@example.com','yash.amin@example.com']);
update public.teams set is_active = false where name = 'UI/UX Team';  -- paused for this edition

-- ───────── skills (levels: 1 beginner · 2 intermediate · 3 advanced · 4 expert) ─────────
select pg_temp.skills('ananya.rao@example.com', array['Content strategy:4:P','Instagram management:4','Social media analytics:3','Caption writing:3','Canva:3']);
select pg_temp.skills('karthik.shetty@example.com', array['Content planning:4:P','Content scheduling:3','YouTube management:2','Community management:3']);
select pg_temp.skills('meera.pai@example.com', array['Reel editing:4:P','Transition editing:4','CapCut:4','Adobe Premiere Pro:3','Alight Motion:3','Adobe After Effects:1:L']);
select pg_temp.skills('nikhil.bhat@example.com', array['Mobile video editing:2','VN:2','CapCut:3','Adobe Premiere Pro::W']);
select pg_temp.skills('sneha.kulkarni@example.com', array['Caption writing:4:P','Hook writing:3','Trend research:3','Script writing:3','Copywriting:3']);
select pg_temp.skills('arjun.nayak@example.com', array['Reel concepts:2','Story creation:2','InShot:2','Video editing::W']);
select pg_temp.skills('diya.hegde@example.com', array['Instagram story management:3:P','Social media analytics:2','Social media design:2','Canva:3']);
select pg_temp.skills('tanvi.shenoy@example.com', array['Caption writing:2','Canva:2']);

select pg_temp.skills('rohan.kamath@example.com', array['Stage photography:4:P','Cinematography:3','Aftermovie editing:3','Adobe Lightroom:4','Adobe Premiere Pro:3','DSLR photography:4']);
select pg_temp.skills('ishaan.prabhu@example.com', array['Event videography:3','Camera operation:3','Interview recording:3','Adobe Premiere Pro:2']);
select pg_temp.skills('kavya.acharya@example.com', array['Candid photography:4:P','Portrait photography:4','Mirrorless photography:3','Adobe Lightroom:4','Lightroom editing:4','Adobe Photoshop:2']);
select pg_temp.skills('aditya.rao@example.com', array['Video editing:4:P','Colour grading:4','Cinematic editing:3','Adobe Premiere Pro:4','DaVinci Resolve:4','Adobe After Effects:2','Sound design:2:L']);
select pg_temp.skills('pooja.mallya@example.com', array['Event photography:3','DSLR photography:3','Adobe Lightroom:3','Photo editing:3:P']);
select pg_temp.skills('varun.shetty@example.com', array['Gimbal operation:3:P','Interview recording:2','Behind-the-scenes recording:3','Final Cut Pro:2']);
select pg_temp.skills('lakshmi.bhandary@example.com', array['Event photography:1:L','Adobe Lightroom:1:L','Photo editing::W']);
select pg_temp.skills('siddharth.kini@example.com', array['Drone operation:4:P','Sound design:3','Adobe Audition:3','Audio editing:3']);
select pg_temp.skills('neha.salian@example.com', array['Video editing:3','Adobe Premiere Pro:3','Motion graphics:2','Colour grading:2:L']);

select pg_temp.skills('aishwarya.nair@example.com', array['Event identity design:4:P','Branding:4','Typography:3','Creative direction:4','Adobe Illustrator:4','Figma:3']);
select pg_temp.skills('rahul.suvarna@example.com', array['Poster design:4:P','Layout design:4','Graphic design:3','Adobe Photoshop:4','Adobe InDesign:3']);
select pg_temp.skills('shreya.d@example.com', array['UI/UX design:4:P','Prototyping:3','Wireframing:3','Motion graphics:3','Figma:4','Adobe After Effects:3']);
select pg_temp.skills('manish.poojary@example.com', array['Social media design:3','Poster design:2','Canva:4','Adobe Photoshop:2']);
select pg_temp.skills('harini.kotian@example.com', array['Illustration:3:P','Typography:2','Digital artwork:3','Adobe Illustrator:2','Adobe Photoshop::W']);
select pg_temp.skills('yash.amin@example.com', array['Presentation design:3','Template creation:2','Figma:2','Canva:3:U']);

-- ───────── equipment ─────────
select pg_temp.gear('rohan.kamath@example.com',  'Sony A7 III body', 'mirrorless');
select pg_temp.gear('rohan.kamath@example.com',  '70–200mm f/2.8 lens', 'lens', 'borrowed', 'limited');
select pg_temp.gear('kavya.acharya@example.com', 'Fujifilm X-T4', 'mirrorless');
select pg_temp.gear('kavya.acharya@example.com', '56mm f/1.2 portrait lens', 'lens');
select pg_temp.gear('pooja.mallya@example.com',  'Canon EOS 90D', 'dslr');
select pg_temp.gear('varun.shetty@example.com',  'DJI RS 3 gimbal', 'gimbal');
select pg_temp.gear('varun.shetty@example.com',  'Rode Wireless GO II', 'microphone');
select pg_temp.gear('siddharth.kini@example.com','DJI Mini 4 Pro', 'drone', 'owned', 'limited');
select pg_temp.gear('ishaan.prabhu@example.com', 'Manfrotto tripod', 'tripod');
select pg_temp.gear('aditya.rao@example.com',    'Editing laptop (RTX 4060, 32 GB)', 'laptop');
select pg_temp.gear('neha.salian@example.com',   'Godox LED panel', 'lighting', 'borrowed', 'unavailable');

-- ───────── portfolio links (example.com placeholders) ─────────
select pg_temp.link('rohan.kamath@example.com',  'instagram', 'https://instagram.example.com/rohan.shoots');
select pg_temp.link('rohan.kamath@example.com',  'youtube',   'https://youtube.example.com/@rohanfilms');
select pg_temp.link('kavya.acharya@example.com', 'behance',   'https://behance.example.com/kavyaacharya');
select pg_temp.link('aditya.rao@example.com',    'drive',     'https://drive.example.com/aditya-reel-2026');
select pg_temp.link('aishwarya.nair@example.com','behance',   'https://behance.example.com/aishwaryanair');
select pg_temp.link('aishwarya.nair@example.com','linkedin',  'https://linkedin.example.com/in/aishwarya-nair');
select pg_temp.link('shreya.d@example.com',      'dribbble',  'https://dribbble.example.com/shreyad');
select pg_temp.link('shreya.d@example.com',      'website',   'https://shreya.example.com');
select pg_temp.link('meera.pai@example.com',     'instagram', 'https://instagram.example.com/meera.reels');

-- ───────── invitations in every state ─────────
insert into public.invites (email, full_name, edition_id, committee_id, role, team_id, invited_by, last_sent_at, send_count, expires_at, revoked_at, revoked_by)
select v.email, v.full_name, public.active_edition_id(), c.id, v.role::public.member_role,
       (select t.id from public.teams t where t.name = v.team),
       pg_temp.pid(v.inviter), now() - v.sent_ago, 1, now() - v.sent_ago + interval '14 days',
       case when v.revoked then now() - interval '1 day' end,
       case when v.revoked then pg_temp.pid(v.inviter) end
from (values
  ('priya.new@example.com',  'Priya Fernandes', 'smc',     'member', 'Content Team',     'karthik.shetty@example.com', interval '2 days',  false),
  ('sameer.new@example.com', 'Sameer Khan',     'media',   'member', 'Photography Team', 'rohan.kamath@example.com',   interval '1 day',   false),
  ('old.invite@example.com', 'Expired Person',  'digital', 'member', null,               'aishwarya.nair@example.com', interval '20 days', false),
  ('changed.mind@example.com','Revoked Person', 'media',   'member', null,               'ishaan.prabhu@example.com',  interval '3 days',  true)
) v(email, full_name, committee, role, team, inviter, sent_ago, revoked)
join public.committees c on c.slug = v.committee;

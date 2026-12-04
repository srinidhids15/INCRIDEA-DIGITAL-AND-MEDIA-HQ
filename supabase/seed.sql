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

-- ───────── tasks (Phase 2): fictional work in every state ─────────
-- p_path walks the task through the workflow so status history looks real; due is relative to now.
create function pg_temp.task(
  p_committee text, p_team text, p_category text, p_title text, p_creator text, p_assignees text[],
  p_priority public.task_priority, p_due interval, p_path text[], p_skills text[] default '{}',
  p_description text default null, p_deliverables text default null
) returns uuid language plpgsql as $$
declare v_id uuid; v_cm uuid; v_ed uuid := public.active_edition_id(); v_step text; v_version int := 0;
begin
  select id into v_cm from public.committees where slug = p_committee;
  insert into public.tasks (edition_id, committee_id, team_id, category_id, title, description, deliverables, priority,
                            start_on, due_at, created_by)
  values (v_ed, v_cm, (select id from public.teams where name = p_team and committee_id = v_cm),
          (select id from public.task_categories where name = p_category and committee_id = v_cm),
          p_title, p_description, p_deliverables, p_priority,
          ((now() + p_due - interval '3 days') at time zone 'Asia/Kolkata')::date, now() + p_due, pg_temp.pid(p_creator))
  returning id into v_id;
  insert into public.task_skills (task_id, skill_id) select v_id, s.id from public.skills s where s.name = any (p_skills);
  insert into public.task_assignments (task_id, membership_id, edition_id, committee_id, assigned_by)
  select v_id, m.id, v_ed, v_cm, pg_temp.pid(p_creator)
  from unnest(p_assignees) with ordinality a(email, n)
  join public.memberships m on m.profile_id = pg_temp.pid(a.email) and m.edition_id = v_ed and m.committee_id = v_cm
  order by a.n;
  foreach v_step in array p_path loop
    if v_step = 'submitted' then
      v_version := v_version + 1;
      insert into public.task_submissions (task_id, version, note, links, submitted_by)
      values (v_id, v_version, 'Version ' || v_version || ' ready.', array['https://drive.example.com/' || v_id || '/v' || v_version],
              pg_temp.pid(p_assignees[1]));
    elsif v_step in ('approved', 'revision_required') then
      insert into public.task_reviews (submission_id, task_id, reviewer_id, decision, feedback)
      select id, v_id, pg_temp.pid(p_creator), v_step,
             case when v_step = 'revision_required' then 'Tighten the first 3 seconds and fix the logo safe area.' end
      from public.task_submissions where task_id = v_id and version = v_version;
    end if;
    update public.tasks set status = v_step::public.task_status,
      blocked_reason = case when v_step = 'blocked' then 'Waiting for raw footage from the venue team.' end
    where id = v_id;
  end loop;
  if 'accepted' = any (p_path) then update public.task_assignments set accepted_at = now() where task_id = v_id; end if;
  return v_id;
end $$;

-- SMC
select pg_temp.task('smc', 'Reel Editing Team', 'Reel editing', 'Edit Robo Wars teaser reel', 'ananya.rao@example.com',
  array['meera.pai@example.com', 'nikhil.bhat@example.com'], 'high', interval '6 hours',
  array['accepted', 'in_progress'], array['Reel editing', 'CapCut', 'Adobe Premiere Pro'],
  '30-second vertical teaser from last year''s Robo Wars footage.', '1080×1920 MP4, under 30 s, with captions burned in.');
select pg_temp.task('smc', 'Content Team', 'Caption writing', 'Captions for Day 1 schedule posts', 'karthik.shetty@example.com',
  array['sneha.kulkarni@example.com'], 'normal', interval '1 day 4 hours',
  array['accepted', 'in_progress', 'submitted'], array['Caption writing', 'Copywriting']);
select pg_temp.task('smc', 'Content Team', 'Script writing', 'Script for "Meet the organisers" reel', 'karthik.shetty@example.com',
  array['arjun.nayak@example.com'], 'normal', interval '3 days',
  array['accepted', 'in_progress', 'submitted', 'revision_required'], array['Script writing']);
select pg_temp.task('smc', null, 'Trend research', 'Trend research: audio for countdown reels', 'ananya.rao@example.com',
  array['diya.hegde@example.com'], 'low', interval '-1 day',
  array['accepted', 'in_progress'], array['Trend research']);
select pg_temp.task('smc', 'Social Media Operations Team', 'Instagram stories', 'Story templates for event days', 'ananya.rao@example.com',
  array['diya.hegde@example.com'], 'normal', interval '-2 days',
  array['accepted', 'in_progress', 'submitted', 'approved', 'completed'], array['Instagram story management']);
select pg_temp.task('smc', null, 'Content planning', 'Plan the two-week countdown calendar', 'ananya.rao@example.com',
  array[]::text[], 'high', interval '5 days', array[]::text[], array['Content planning']);
select pg_temp.task('smc', 'Reel Editing Team', 'Reel creation', 'Pro-show hype reel', 'meera.pai@example.com',
  array['arjun.nayak@example.com'], 'urgent', interval '2 days', array[]::text[], array['Reel concepts']);

-- Media
select pg_temp.task('media', 'Video Editing Team', 'Video editing', 'Promo edit: Incridea 2027 announcement', 'rohan.kamath@example.com',
  array['aditya.rao@example.com', 'neha.salian@example.com'], 'urgent', interval '1 day',
  array['accepted', 'in_progress', 'blocked'], array['Video editing', 'Adobe Premiere Pro', 'Colour grading'],
  'Cut a 60 s announcement promo from the archive.', 'Master ProRes + 1080p H.264, link via Drive.');
select pg_temp.task('media', 'Photography Team', 'Photo editing', 'Edit inauguration photo set', 'ishaan.prabhu@example.com',
  array['pooja.mallya@example.com', 'kavya.acharya@example.com'], 'high', interval '-6 hours',
  array['accepted', 'in_progress', 'submitted', 'under_review'], array['Photo editing', 'Adobe Lightroom']);
select pg_temp.task('media', 'Videography Team', 'Interview recording', 'Record judge interviews (Day 1)', 'ishaan.prabhu@example.com',
  array['varun.shetty@example.com'], 'normal', interval '4 days', array[]::text[], array['Interview recording', 'Gimbal operation']);
select pg_temp.task('media', null, 'Footage organisation', 'Organise last year''s archive on Drive', 'rohan.kamath@example.com',
  array['lakshmi.bhandary@example.com'], 'low', interval '-5 days',
  array['accepted', 'in_progress', 'submitted', 'approved', 'completed']);
update public.tasks set completed_at = due_at + interval '1 day' where title = 'Organise last year''s archive on Drive';  -- finished late

-- Digital
select pg_temp.task('digital', 'Graphic Design Team', 'Poster design', 'Main event poster (A3 print)', 'aishwarya.nair@example.com',
  array['rahul.suvarna@example.com', 'harini.kotian@example.com'], 'urgent', interval '2 days',
  array['accepted', 'in_progress'], array['Poster design', 'Adobe Photoshop', 'Typography'],
  'Hero poster for the fest. Use the event identity kit.', 'Print-ready PDF (CMYK, 3 mm bleed) + Instagram 4:5 crop.');
select pg_temp.task('digital', 'Graphic Design Team', 'Social media creatives', 'Sponsor thank-you creatives', 'rahul.suvarna@example.com',
  array['manish.poojary@example.com'], 'normal', interval '0 hours',
  array['accepted'], array['Social media design', 'Canva']);
select pg_temp.task('digital', null, 'Presentation design', 'Pitch deck for sponsors', 'aishwarya.nair@example.com',
  array['yash.amin@example.com'], 'normal', interval '6 days', array[]::text[], array['Presentation design']);
select pg_temp.task('digital', null, 'Event branding', 'Wayfinding signage set', 'aishwarya.nair@example.com',
  array['harini.kotian@example.com'], 'high', interval '-3 days',
  array['accepted', 'in_progress', 'submitted', 'approved'], array['Branding', 'Adobe Illustrator']);
-- Cross-committee member Diya works on a Digital task too.
select pg_temp.task('digital', null, 'Social media creatives', 'Countdown story stickers', 'rahul.suvarna@example.com',
  array['diya.hegde@example.com'], 'low', interval '3 days', array['accepted'], array['Social media design']);

-- A dependency: the SMC post can't go out before Digital's poster… same committee only in this seed.
insert into public.task_dependencies (task_id, depends_on_id, created_by)
select a.id, b.id, pg_temp.pid('aishwarya.nair@example.com') from public.tasks a, public.tasks b
where a.title = 'Sponsor thank-you creatives' and b.title = 'Pitch deck for sponsors';

insert into public.task_comments (task_id, author_id, body)
select id, pg_temp.pid('ananya.rao@example.com'), 'Keep the hook under 2 seconds. Reference reel is in the links.' from public.tasks where title = 'Edit Robo Wars teaser reel';
insert into public.task_attachments (task_id, kind, url, title, added_by)
select id, 'link', 'https://youtube.example.com/watch?v=reference', 'Reference reel', pg_temp.pid('ananya.rao@example.com') from public.tasks where title = 'Edit Robo Wars teaser reel';

-- ───────── events & coverage (Phase 3): fictional fest schedule relative to today ─────────
-- Act as the relevant head while seeding so assigned_by / activity look real and they aren't notified of their own work.
create function pg_temp.as_user(p_email text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.pid(p_email), 'role', 'authenticated')::text, false)
$$;
-- India-time wall clock N days from today.
create function pg_temp.at(p_day int, p_time text) returns timestamptz language sql as $$
  select ((((now() at time zone 'Asia/Kolkata')::date + p_day)::text || ' ' || p_time)::timestamp at time zone 'Asia/Kolkata')
$$;
create function pg_temp.ev(p_code text) returns uuid language sql as $$ select id from public.events where code = p_code $$;
create function pg_temp.cm(p_slug text) returns uuid language sql as $$ select id from public.committees where slug = p_slug $$;
create function pg_temp.mem(p_email text, p_committee text) returns uuid language sql as $$
  select id from public.memberships where profile_id = pg_temp.pid(p_email) and committee_id = pg_temp.cm(p_committee)
    and edition_id = public.active_edition_id()
$$;

create function pg_temp.event(p_code text, p_name text, p_category text, p_venue text, p_committees text[],
  p_creator text, p_description text, p_coordinator text default null) returns uuid language plpgsql as $$
declare v_id uuid;
begin
  perform pg_temp.as_user(p_creator);
  insert into public.events (edition_id, code, name, description, category_id, venue, coordinator_name, status, created_by,
                             reference_links, requirements)
  values (public.active_edition_id(), p_code, p_name, p_description,
          (select id from public.event_categories where name = p_category), p_venue, p_coordinator, 'scheduled',
          pg_temp.pid(p_creator), '[{"url":"https://drive.example.com/incridea/run-sheet","title":"Run sheet"}]',
          'Coverage brief and run sheet are in the references.')
  returning id into v_id;
  insert into public.event_committees (event_id, committee_id, edition_id)
  select v_id, pg_temp.cm(c), public.active_edition_id() from unnest(p_committees) c;
  return v_id;
end $$;
create function pg_temp.session(p_code text, p_title text, p_day int, p_from text, p_to text, p_venue text default null)
returns void language sql as $$
  insert into public.event_sessions (event_id, title, starts_at, ends_at, venue)
  values (pg_temp.ev(p_code), p_title, pg_temp.at(p_day, p_from), pg_temp.at(p_day, p_to), p_venue)
$$;
create function pg_temp.need(p_code text, p_committee text, p_role text, p_count int, p_mandatory boolean default true)
returns void language sql as $$
  insert into public.event_requirements (event_id, committee_id, edition_id, role_id, required_count, mandatory)
  select pg_temp.ev(p_code), r.committee_id, public.active_edition_id(), r.id, p_count, p_mandatory
  from public.coverage_roles r where r.committee_id = pg_temp.cm(p_committee) and r.name = p_role
$$;
create function pg_temp.duty(p_code text, p_committee text, p_email text, p_role text, p_day int, p_report text,
  p_from text, p_to text, p_location text, p_status text default 'assigned', p_team text default null,
  p_override text default null, p_instructions text default null) returns uuid language plpgsql as $$
declare v_id uuid; v_role uuid := (select id from public.coverage_roles where committee_id = pg_temp.cm(p_committee) and name = p_role);
begin
  insert into public.event_assignments (event_id, committee_id, edition_id, membership_id, team_id, role_id, requirement_id,
    responsibility, reporting_at, starts_at, ends_at, location, instructions, status, confirmed_at, override_reason, assigned_by)
  values (pg_temp.ev(p_code), pg_temp.cm(p_committee), public.active_edition_id(), pg_temp.mem(p_email, p_committee),
    (select id from public.teams where name = p_team and committee_id = pg_temp.cm(p_committee)), v_role,
    (select id from public.event_requirements where event_id = pg_temp.ev(p_code) and role_id = v_role limit 1),
    p_role, case when p_report is not null then pg_temp.at(p_day, p_report) end, pg_temp.at(p_day, p_from), pg_temp.at(p_day, p_to),
    p_location, p_instructions, p_status, case when p_status = 'confirmed' then now() end, p_override, auth.uid())
  returning id into v_id;
  return v_id;
end $$;
create function pg_temp.deliverable(p_code text, p_committee text, p_type text, p_name text, p_email text,
  p_due timestamptz, p_task text default null, p_format text default null, p_dimensions text default null)
returns void language sql as $$
  insert into public.event_deliverables (event_id, committee_id, edition_id, type_id, name, membership_id, task_id, due_at, format, dimensions)
  select pg_temp.ev(p_code), pg_temp.cm(p_committee), public.active_edition_id(),
    (select id from public.deliverable_types where committee_id = pg_temp.cm(p_committee) and name = p_type), p_name,
    pg_temp.mem(p_email, p_committee), (select id from public.tasks where title = p_task), p_due, p_format, p_dimensions
$$;
create function pg_temp.content(p_code text, p_phase text, p_title text, p_email text, p_at timestamptz,
  p_status text default 'planned', p_task text default null) returns void language sql as $$
  insert into public.event_content_items (event_id, committee_id, edition_id, phase, title, membership_id, planned_at, status, task_id)
  values (pg_temp.ev(p_code), pg_temp.cm('smc'), public.active_edition_id(), p_phase, p_title,
          case when p_email is not null then pg_temp.mem(p_email, 'smc') end, p_at, p_status,
          (select id from public.tasks where title = p_task))
$$;
create function pg_temp.gear_plan(p_code text, p_item text, p_category text, p_source text, p_owner_item text,
  p_responsible text, p_day int, p_from text, p_to text, p_status text, p_provider text default null) returns void language sql as $$
  insert into public.event_equipment (event_id, committee_id, edition_id, item, category, source, member_equipment_id, provider,
    responsible_membership_id, reserved_from, return_by, status)
  values (pg_temp.ev(p_code), pg_temp.cm('media'), public.active_edition_id(), p_item, p_category, p_source,
    (select id from public.member_equipment where name = p_owner_item), p_provider, pg_temp.mem(p_responsible, 'media'),
    pg_temp.at(p_day, p_from), pg_temp.at(p_day, p_to), p_status)
$$;

-- Inauguration: all three committees, mostly staffed, two gaps on purpose.
select pg_temp.event('INAUG', 'Inauguration Ceremony', 'Inauguration', 'Main Stage', array['media', 'smc', 'digital'],
  'admin@example.com', 'Opening ceremony with the chief guest, lamp lighting and the fest reveal.', 'Prof. R. Shenoy (Cultural Secretary)');
select pg_temp.session('INAUG', null, 3, '09:30', '11:30');
update public.event_committees set responsibilities = case committee_id
  when pg_temp.cm('media') then 'Full photo and video coverage of the ceremony; highlight reel by evening.'
  when pg_temp.cm('smc') then 'Live stories from the stage, a recap reel the same day.'
  else 'Reveal poster on screen, live result/announcement creatives.' end
where event_id = pg_temp.ev('INAUG');
select pg_temp.need('INAUG', 'media', 'Main photographer', 1);
select pg_temp.need('INAUG', 'media', 'Stage photographer', 1);
select pg_temp.need('INAUG', 'media', 'Main videographer', 1);
select pg_temp.need('INAUG', 'media', 'Gimbal operator', 1);
select pg_temp.need('INAUG', 'smc', 'Live Instagram stories', 1);
select pg_temp.need('INAUG', 'smc', 'Reel recording coordination', 1);
select pg_temp.need('INAUG', 'digital', 'Event poster designer', 1);
select pg_temp.need('INAUG', 'digital', 'Story designer', 1);
select pg_temp.as_user('rohan.kamath@example.com');
select pg_temp.duty('INAUG', 'media', 'kavya.acharya@example.com', 'Main photographer', 3, '09:00', '09:30', '11:30', 'Main Stage', 'confirmed', 'Photography Team',
  null, 'Cover the lamp lighting from the front pit. Chief guest arrives 9:20.');
select pg_temp.duty('INAUG', 'media', 'pooja.mallya@example.com', 'Stage photographer', 3, '09:00', '09:30', '11:30', 'Main Stage', 'assigned', 'Photography Team');
select pg_temp.duty('INAUG', 'media', 'ishaan.prabhu@example.com', 'Main videographer', 3, '09:00', '09:30', '11:30', 'Main Stage', 'confirmed', 'Videography Team');
select pg_temp.duty('INAUG', 'media', 'varun.shetty@example.com', 'Gimbal operator', 3, '09:00', '09:30', '11:30', 'Main Stage', 'assigned', 'Videography Team');
select pg_temp.as_user('ananya.rao@example.com');
select pg_temp.duty('INAUG', 'smc', 'diya.hegde@example.com', 'Live Instagram stories', 3, '09:15', '09:30', '11:30', 'Main Stage', 'confirmed',
  'Social Media Operations Team', null, 'Post within 5 minutes of each moment. Tag the chief guest.');
select pg_temp.as_user('aishwarya.nair@example.com');
select pg_temp.duty('INAUG', 'digital', 'rahul.suvarna@example.com', 'Event poster designer', 3, null, '08:30', '11:30', 'Media Room', 'assigned', 'Graphic Design Team');

-- Robo Wars: two-day event (prelims and finals).
select pg_temp.event('ROBOWARS', 'Robo Wars', 'Technical', 'Arena (Ground floor, Mech block)', array['media', 'smc'],
  'rohan.kamath@example.com', 'Combat robotics: prelims on day 1, finals on day 2.', 'Robotics Club');
select pg_temp.session('ROBOWARS', 'Prelims', 3, '14:00', '18:00');
select pg_temp.session('ROBOWARS', 'Finals', 4, '14:00', '19:00');
select pg_temp.need('ROBOWARS', 'media', 'Sports/action photographer', 2);
select pg_temp.need('ROBOWARS', 'media', 'Main videographer', 1);
select pg_temp.need('ROBOWARS', 'smc', 'Reel editing', 1, false);
select pg_temp.as_user('rohan.kamath@example.com');
select pg_temp.duty('ROBOWARS', 'media', 'pooja.mallya@example.com', 'Sports/action photographer', 3, '13:30', '14:00', '18:00', 'Arena', 'confirmed', 'Photography Team');
select pg_temp.duty('ROBOWARS', 'media', 'lakshmi.bhandary@example.com', 'Sports/action photographer', 4, '13:30', '14:00', '19:00', 'Arena', 'assigned', 'Photography Team');
select pg_temp.duty('ROBOWARS', 'media', 'siddharth.kini@example.com', 'Main videographer', 3, '13:30', '14:00', '18:00', 'Arena', 'assigned', 'Videography Team');
-- An authorised override: Varun's gimbal shift at the inauguration overlaps this one.
select pg_temp.duty('ROBOWARS', 'media', 'varun.shetty@example.com', 'Behind-the-scenes videographer', 3, null, '11:00', '12:30', 'Arena', 'assigned', 'Videography Team',
  'Hands the gimbal to Ishaan at 11:00 for the pit-crew BTS; approved by Rohan.');
update public.tasks set event_id = pg_temp.ev('ROBOWARS') where title = 'Edit Robo Wars teaser reel';

-- Pro Show: big night, deliberately under-staffed.
select pg_temp.event('PRONITE', 'Pro Show Night', 'Performance', 'Main Stage', array['media', 'smc', 'digital'],
  'ananya.rao@example.com', 'Headline concert. Pit access by wristband only.', 'Cultural Committee');
select pg_temp.session('PRONITE', null, 4, '18:30', '22:30');
select pg_temp.need('PRONITE', 'media', 'Stage photographer', 2);
select pg_temp.need('PRONITE', 'media', 'Cinematographer', 1);
select pg_temp.need('PRONITE', 'media', 'Audience photographer', 1);
select pg_temp.need('PRONITE', 'smc', 'Live Instagram stories', 1);
select pg_temp.need('PRONITE', 'smc', 'Reel editing', 1);
select pg_temp.need('PRONITE', 'digital', 'Announcement creatives', 1);
select pg_temp.as_user('rohan.kamath@example.com');
select pg_temp.duty('PRONITE', 'media', 'rohan.kamath@example.com', 'Stage photographer', 4, '18:00', '18:30', '22:30', 'Main Stage', 'confirmed');
select pg_temp.as_user('ananya.rao@example.com');
select pg_temp.duty('PRONITE', 'smc', 'diya.hegde@example.com', 'Live Instagram stories', 4, '18:15', '18:30', '22:30', 'Main Stage', 'assigned', 'Social Media Operations Team');

-- Battle of Bands: planning, requirements set, nobody assigned yet.
select pg_temp.event('BOTB', 'Battle of Bands', 'Cultural', 'Open Air Theatre', array['media', 'smc'],
  'ananya.rao@example.com', 'Inter-college band competition.', 'Music Club');
select pg_temp.session('BOTB', null, 5, '16:00', '20:00');
update public.events set status = 'planning' where code = 'BOTB';
select pg_temp.need('BOTB', 'media', 'Stage photographer', 1);
select pg_temp.need('BOTB', 'media', 'Main videographer', 1);
select pg_temp.need('BOTB', 'smc', 'Reel recording coordination', 1);

-- Draft workshop (Digital only).
select pg_temp.event('SPRINT', 'Design Sprint Workshop', 'Workshop', 'Seminar Hall 2', array['digital'],
  'aishwarya.nair@example.com', 'Half-day hands-on design sprint for participants.');
select pg_temp.session('SPRINT', null, 5, '10:00', '13:00');
update public.events set status = 'draft' where code = 'SPRINT';

-- Happening right now (handy for the Ongoing view).
select pg_temp.event('EXPO', 'Poster Exhibition', 'Cultural', 'Gallery Block', array['digital', 'media'],
  'aishwarya.nair@example.com', 'Exhibition of student poster art.');
insert into public.event_sessions (event_id, title, starts_at, ends_at)
values (pg_temp.ev('EXPO'), null, date_trunc('hour', now()) - interval '2 hours', date_trunc('hour', now()) + interval '5 hours');
update public.events set status = 'ongoing' where code = 'EXPO';
select pg_temp.need('EXPO', 'media', 'Candid photographer', 1);
select pg_temp.as_user('rohan.kamath@example.com');
insert into public.event_assignments (event_id, committee_id, edition_id, membership_id, team_id, role_id, requirement_id, responsibility,
  starts_at, ends_at, location, status, confirmed_at, assigned_by)
select pg_temp.ev('EXPO'), pg_temp.cm('media'), public.active_edition_id(), pg_temp.mem('kavya.acharya@example.com', 'media'),
  (select id from public.teams where name = 'Photography Team'), r.id,
  (select id from public.event_requirements where event_id = pg_temp.ev('EXPO')), r.name,
  date_trunc('hour', now()) - interval '1 hour', date_trunc('hour', now()) + interval '1 hour', 'Gallery Block', 'confirmed', now(), auth.uid()
from public.coverage_roles r where r.name = 'Candid photographer';

-- Cancelled: duties are stood down automatically and their members told.
select pg_temp.event('HUNT', 'Treasure Hunt', 'Informal', 'Campus-wide', array['smc'],
  'ananya.rao@example.com', 'Clue trail across campus.');
select pg_temp.session('HUNT', null, 4, '10:00', '13:00');
select pg_temp.as_user('ananya.rao@example.com');
select pg_temp.duty('HUNT', 'smc', 'arjun.nayak@example.com', 'Behind-the-scenes updates', 4, null, '10:00', '13:00', 'Campus-wide');
update public.events set status = 'cancelled', cancelled_reason = 'Clashes with the rain forecast; moved to next edition.' where code = 'HUNT';

-- Already happened: everything delivered.
select pg_temp.event('LAUNCH', 'Pre-fest Launch', 'Informal', 'Main Stage', array['smc', 'media'],
  'ananya.rao@example.com', 'Theme reveal and countdown kick-off.');
select pg_temp.session('LAUNCH', null, -6, '17:00', '19:00');
select pg_temp.need('LAUNCH', 'media', 'Main photographer', 1);
select pg_temp.as_user('rohan.kamath@example.com');
select pg_temp.duty('LAUNCH', 'media', 'kavya.acharya@example.com', 'Main photographer', -6, '16:30', '17:00', '19:00', 'Main Stage', 'confirmed', 'Photography Team');
update public.event_assignments set status = 'completed' where event_id = pg_temp.ev('LAUNCH');
update public.events set status = 'completed' where code = 'LAUNCH';

-- Event work lives in tasks: a few tasks tied to the inauguration.
select pg_temp.as_user('rohan.kamath@example.com');
select pg_temp.task('media', 'Video Editing Team', 'Highlight reel', 'Inauguration highlight reel', 'rohan.kamath@example.com',
  array['aditya.rao@example.com'], 'high', interval '3 days 12 hours', array['accepted'], array['Video editing']);
select pg_temp.as_user('aishwarya.nair@example.com');
select pg_temp.task('digital', 'Graphic Design Team', 'Event posters', 'Inauguration reveal poster', 'aishwarya.nair@example.com',
  array['rahul.suvarna@example.com'], 'high', interval '1 day', array['accepted', 'in_progress', 'submitted', 'approved', 'completed'],
  array['Poster design']);
select pg_temp.as_user('ananya.rao@example.com');
select pg_temp.task('smc', 'Reel Editing Team', 'Reel editing', 'Inauguration recap reel', 'ananya.rao@example.com',
  array['meera.pai@example.com'], 'normal', interval '3 days 14 hours', array[]::text[], array['Reel editing']);
update public.tasks set event_id = pg_temp.ev('INAUG')
where title in ('Inauguration highlight reel', 'Inauguration reveal poster', 'Inauguration recap reel');

select pg_temp.deliverable('INAUG', 'media', 'Raw photographs', 'Raw photographs (all cards)', 'kavya.acharya@example.com', pg_temp.at(3, '14:00'));
select pg_temp.deliverable('INAUG', 'media', 'Highlight reel', 'Inauguration highlight reel', 'aditya.rao@example.com', pg_temp.at(3, '21:00'),
  'Inauguration highlight reel', 'MP4 1080p', '16:9, under 90 s');
select pg_temp.deliverable('INAUG', 'smc', 'Event recap', 'Same-day recap reel', 'meera.pai@example.com', pg_temp.at(3, '23:00'),
  'Inauguration recap reel', 'Reel', '1080×1920');
select pg_temp.deliverable('INAUG', 'digital', 'Event poster', 'Reveal poster', 'rahul.suvarna@example.com', pg_temp.at(1, '18:00'),
  'Inauguration reveal poster', 'PNG + PDF', '1920×1080 screen, A2 print');
select pg_temp.deliverable('INAUG', 'digital', 'Schedule graphic', 'Day 1 schedule graphic', 'manish.poojary@example.com', pg_temp.at(2, '20:00'),
  null, 'PNG', '1080×1350 (Instagram)');

select pg_temp.content('INAUG', 'before', 'Countdown story: "Tomorrow, 9:30"', 'diya.hegde@example.com', pg_temp.at(2, '19:00'), 'ready');
select pg_temp.content('INAUG', 'start', 'Opening coverage: guest arrival + lamp lighting', 'diya.hegde@example.com', pg_temp.at(3, '09:35'));
select pg_temp.content('INAUG', 'during', 'Live updates every 15 minutes', 'diya.hegde@example.com', pg_temp.at(3, '10:00'));
select pg_temp.content('INAUG', 'main', 'Reel recording: fest reveal moment', null, pg_temp.at(3, '11:00'));
select pg_temp.content('INAUG', 'after', 'Highlight story set', 'sneha.kulkarni@example.com', pg_temp.at(3, '13:00'));
select pg_temp.content('INAUG', 'final', 'Recap reel', 'meera.pai@example.com', pg_temp.at(3, '23:00'), 'planned', 'Inauguration recap reel');

select pg_temp.as_user('rohan.kamath@example.com');
select pg_temp.gear_plan('INAUG', 'Fujifilm X-T4', 'mirrorless', 'member', 'Fujifilm X-T4', 'kavya.acharya@example.com', 3, '08:30', '13:00', 'confirmed');
select pg_temp.gear_plan('INAUG', 'DJI RS 3 gimbal', 'gimbal', 'member', 'DJI RS 3 gimbal', 'varun.shetty@example.com', 3, '08:30', '13:00', 'requested');
select pg_temp.gear_plan('INAUG', 'Tripod (college AV room)', 'tripod', 'college', null, 'ishaan.prabhu@example.com', 3, '08:00', '13:00', 'confirmed', 'College AV room');
select pg_temp.gear_plan('INAUG', 'Godox LED panel', 'lighting', 'member', 'Godox LED panel', 'ishaan.prabhu@example.com', 3, '08:30', '13:00', 'requested');

-- A member asks for a change.
select pg_temp.as_user('varun.shetty@example.com');
insert into public.event_assignment_requests (assignment_id, kind, message, requested_by)
select a.id, 'conflict', 'I have a lab viva until 10:00 on that day. Can someone cover the first half hour?', auth.uid()
from public.event_assignments a where a.event_id = pg_temp.ev('INAUG') and a.responsibility = 'Gimbal operator';


-- ───────── availability (Phase 4): blocks, fest-day shifts, live duty status ─────────
create function pg_temp.away(p_email text, p_from timestamptz, p_to timestamptz, p_reason text, p_note text default null)
returns void language sql as $$
  insert into public.unavailability (profile_id, edition_id, starts_at, ends_at, reason, note, created_by)
  values (pg_temp.pid(p_email), public.active_edition_id(), p_from, p_to, p_reason, p_note, pg_temp.pid(p_email))
$$;
create function pg_temp.shift(p_committee text, p_label text, p_from timestamptz, p_to timestamptz, p_cap int, p_by text)
returns uuid language sql as $$
  insert into public.shifts (edition_id, committee_id, label, starts_at, ends_at, capacity, created_by)
  values (public.active_edition_id(), pg_temp.cm(p_committee), p_label, p_from, p_to, p_cap, pg_temp.pid(p_by)) returning id
$$;
create function pg_temp.signup(p_committee text, p_label text, p_email text, p_status text default 'preferred')
returns void language sql as $$
  insert into public.shift_signups (shift_id, membership_id, edition_id, committee_id, status)
  select s.id, pg_temp.mem(p_email, p_committee), s.edition_id, s.committee_id, p_status
  from public.shifts s where s.committee_id = pg_temp.cm(p_committee) and s.label = p_label
$$;

-- Default is available; only exceptions are recorded. Nobody has a duty inside these windows.
select pg_temp.away('neha.salian@example.com', pg_temp.at(7, '00:00'), pg_temp.at(10, '00:00'), 'exam', 'Internal assessment 2');
select pg_temp.away('siddharth.kini@example.com', pg_temp.at(4, '09:00'), pg_temp.at(5, '09:00'), 'travel', 'Cousin''s wedding');
select pg_temp.away('lakshmi.bhandary@example.com', pg_temp.at(5, '09:00'), pg_temp.at(5, '12:00'), 'class', 'Lab makeup class');
select pg_temp.away('manish.poojary@example.com', pg_temp.at(8, '00:00'), pg_temp.at(13, '00:00'), 'exam');

select pg_temp.as_user('rohan.kamath@example.com');
select pg_temp.shift('media', 'Day 1 · Morning', pg_temp.at(3, '08:00'), pg_temp.at(3, '14:00'), 4, 'rohan.kamath@example.com');
select pg_temp.shift('media', 'Day 1 · Evening', pg_temp.at(3, '14:00'), pg_temp.at(3, '20:00'), 4, 'rohan.kamath@example.com');
select pg_temp.shift('media', 'Day 2 · Morning', pg_temp.at(4, '08:00'), pg_temp.at(4, '14:00'), 3, 'rohan.kamath@example.com');
select pg_temp.shift('media', 'Day 2 · Evening', pg_temp.at(4, '14:00'), pg_temp.at(4, '20:00'), 3, 'rohan.kamath@example.com');
select pg_temp.shift('media', 'Day 2 · Night', pg_temp.at(4, '20:00'), pg_temp.at(5, '01:00'), 2, 'rohan.kamath@example.com');
select pg_temp.shift('smc', 'Day 1 · Full day', pg_temp.at(3, '09:00'), pg_temp.at(3, '21:00'), null, 'ananya.rao@example.com');
select pg_temp.shift('digital', 'Day 1 · Morning', pg_temp.at(3, '08:00'), pg_temp.at(3, '14:00'), 2, 'aishwarya.nair@example.com');
select pg_temp.signup('media', 'Day 1 · Morning', 'kavya.acharya@example.com', 'confirmed');
select pg_temp.signup('media', 'Day 1 · Morning', 'ishaan.prabhu@example.com', 'confirmed');
select pg_temp.signup('media', 'Day 1 · Morning', 'pooja.mallya@example.com');
select pg_temp.signup('media', 'Day 1 · Morning', 'varun.shetty@example.com');
select pg_temp.signup('media', 'Day 1 · Evening', 'siddharth.kini@example.com');
select pg_temp.signup('media', 'Day 2 · Evening', 'lakshmi.bhandary@example.com');
select pg_temp.signup('smc', 'Day 1 · Full day', 'diya.hegde@example.com');
select pg_temp.signup('digital', 'Day 1 · Morning', 'rahul.suvarna@example.com', 'confirmed');

insert into public.duty_status (profile_id, edition_id, status, venue)
values (pg_temp.pid('arjun.nayak@example.com'), public.active_edition_id(), 'on_duty', 'Campus-wide'),
       (pg_temp.pid('kavya.acharya@example.com'), public.active_edition_id(), 'break', null);

-- ───────── projects & asset library (Phase 5) ─────────
create function pg_temp.task_id(p_title text) returns uuid language sql as $$ select id from public.tasks where title = p_title $$;
create function pg_temp.project(p_name text) returns uuid language sql as $$ select id from public.projects where name = p_name $$;
create function pg_temp.pmember(p_project text, p_email text, p_committee text, p_role text) returns void language sql as $$
  insert into public.project_members (project_id, membership_id, committee_id, edition_id, role)
  values (pg_temp.project(p_project), pg_temp.mem(p_email, p_committee), pg_temp.cm(p_committee), public.active_edition_id(), p_role)
$$;
create function pg_temp.collection(p_name text, p_description text) returns void language sql as $$
  insert into public.asset_collections (edition_id, name, description) values (public.active_edition_id(), p_name, p_description)
$$;
-- Seeded assets are Drive links (no binary files in seed storage).
create function pg_temp.asset(p_committee text, p_name text, p_category text, p_visibility text, p_tags text[],
  p_url text, p_task text default null, p_description text default null) returns uuid language plpgsql as $$
declare v_id uuid;
begin
  insert into public.assets (edition_id, committee_id, category_id, name, description, tags, visibility, task_id)
  values (public.active_edition_id(), pg_temp.cm(p_committee), (select id from public.asset_categories where name = p_category),
          p_name, p_description, p_tags, p_visibility, pg_temp.task_id(p_task))
  returning id into v_id;
  insert into public.asset_versions (asset_id, kind, url, file_name, note, task_id)
  values (v_id, 'link', p_url, p_name, 'First upload', pg_temp.task_id(p_task));
  return v_id;
end $$;
create function pg_temp.link_asset(p_asset text, p_project text default null, p_event text default null, p_collection text default null)
returns void language sql as $$
  insert into public.asset_links (asset_id, edition_id, project_id, event_id, collection_id)
  values ((select id from public.assets where name = p_asset), public.active_edition_id(), pg_temp.project(p_project), pg_temp.ev(p_event),
          (select id from public.asset_collections where name = p_collection))
$$;

-- Media leads the aftermovie; SMC joined. Digital leads the branding kit; Media's invitation is still pending.
select pg_temp.as_user('rohan.kamath@example.com');
select public.create_project(pg_temp.cm('media'), 'Incridea 2027 Aftermovie',
  'One aftermovie and a teaser cut from all three days. SMC handles the reel versions.',
  (now() at time zone 'Asia/Kolkata')::date, (now() at time zone 'Asia/Kolkata')::date + 21, 'high');
insert into public.project_committees (project_id, committee_id, edition_id) values
  (pg_temp.project('Incridea 2027 Aftermovie'), pg_temp.cm('smc'), public.active_edition_id());
select pg_temp.as_user('ananya.rao@example.com');
update public.project_committees set status = 'joined' where project_id = pg_temp.project('Incridea 2027 Aftermovie') and committee_id = pg_temp.cm('smc');
select pg_temp.pmember('Incridea 2027 Aftermovie', 'meera.pai@example.com', 'smc', 'contributor');
select pg_temp.as_user('rohan.kamath@example.com');
select pg_temp.pmember('Incridea 2027 Aftermovie', 'aditya.rao@example.com', 'media', 'contributor');
select pg_temp.pmember('Incridea 2027 Aftermovie', 'kavya.acharya@example.com', 'media', 'contributor');
select pg_temp.pmember('Incridea 2027 Aftermovie', 'pooja.mallya@example.com', 'media', 'viewer');
insert into public.project_tasks (project_id, task_id, edition_id) values
  (pg_temp.project('Incridea 2027 Aftermovie'), pg_temp.task_id('Promo edit: Incridea 2027 announcement'), public.active_edition_id()),
  (pg_temp.project('Incridea 2027 Aftermovie'), pg_temp.task_id('Edit inauguration photo set'), public.active_edition_id());
insert into public.project_events (project_id, event_id, edition_id) values
  (pg_temp.project('Incridea 2027 Aftermovie'), pg_temp.ev('INAUG'), public.active_edition_id()),
  (pg_temp.project('Incridea 2027 Aftermovie'), pg_temp.ev('PRONITE'), public.active_edition_id());
insert into public.project_posts (project_id, kind, body)
values (pg_temp.project('Incridea 2027 Aftermovie'), 'announcement', 'All raw footage goes to the shared Drive folder by midnight each fest day. Name files DAY-CAM-CLIP.');
update public.project_posts set pinned = true where kind = 'announcement';
select pg_temp.as_user('aditya.rao@example.com');
insert into public.project_posts (project_id, body, links, mentions)
values (pg_temp.project('Incridea 2027 Aftermovie'), 'Rough structure is up: cold open on the inauguration lamp, then Pro Show build-up. @Kavya Acharya can you pull 20 selects for the opening?',
        array['https://drive.example.com/aftermovie-structure'], array[pg_temp.pid('kavya.acharya@example.com')]);
select pg_temp.as_user('meera.pai@example.com');
insert into public.project_comments (post_id, project_id, body)
select id, project_id, 'We''ll cut a 30 s vertical version from this for the reel.' from public.project_posts where body like 'Rough structure%';

select pg_temp.as_user('aishwarya.nair@example.com');
select public.create_project(pg_temp.cm('digital'), 'Official Branding Kit',
  'Logo lockups, colour and type rules, poster and social templates for every committee.',
  (now() at time zone 'Asia/Kolkata')::date - 7, (now() at time zone 'Asia/Kolkata')::date + 10, 'urgent');
insert into public.project_committees (project_id, committee_id, edition_id) values
  (pg_temp.project('Official Branding Kit'), pg_temp.cm('media'), public.active_edition_id());
select pg_temp.pmember('Official Branding Kit', 'rahul.suvarna@example.com', 'digital', 'contributor');
select pg_temp.pmember('Official Branding Kit', 'harini.kotian@example.com', 'digital', 'contributor');
insert into public.project_tasks (project_id, task_id, edition_id) values
  (pg_temp.project('Official Branding Kit'), pg_temp.task_id('Main event poster (A3 print)'), public.active_edition_id()),
  (pg_temp.project('Official Branding Kit'), pg_temp.task_id('Wayfinding signage set'), public.active_edition_id());

select pg_temp.collection('Incridea 2027', 'Everything shot and designed for this edition.');
select pg_temp.collection('Main Stage', 'Inauguration, Pro Show and other Main Stage events.');
select pg_temp.collection('Official Branding', 'Approved identity files. Use these, not old copies.');

select pg_temp.asset('digital', 'Incridea 2027 logo lockups', 'Branding assets', 'edition', array['logo', 'identity'],
  'https://drive.example.com/branding/logo-lockups', null, 'Horizontal, stacked and mono lockups.');
select public.set_asset_status((select id from public.assets where name = 'Incridea 2027 logo lockups'), 'approved');
select public.set_asset_status((select id from public.assets where name = 'Incridea 2027 logo lockups'), 'published', 'public');
select pg_temp.link_asset('Incridea 2027 logo lockups', p_collection => 'Official Branding');
select pg_temp.link_asset('Incridea 2027 logo lockups', p_project => 'Official Branding Kit');
select pg_temp.as_user('rahul.suvarna@example.com');
select pg_temp.asset('digital', 'Main event poster', 'Event posters', 'committee', array['poster', 'print'],
  'https://drive.example.com/posters/main-a3', 'Main event poster (A3 print)');
select pg_temp.link_asset('Main event poster', p_project => 'Official Branding Kit');
select pg_temp.link_asset('Main event poster', p_collection => 'Main Stage');
select pg_temp.as_user('aishwarya.nair@example.com');
select pg_temp.asset('digital', 'Sponsor contract artwork', 'Branding assets', 'restricted', array['sponsor'],
  'https://drive.example.com/sponsors/contract-artwork', null, 'Under NDA until the sponsor announces.');

select pg_temp.as_user('pooja.mallya@example.com');
select pg_temp.asset('media', 'Inauguration selects', 'Selected photographs', 'edition', array['inauguration', 'stage'],
  'https://drive.example.com/photos/inaug-selects', 'Edit inauguration photo set');
insert into public.asset_versions (asset_id, kind, url, file_name, note, task_id)
select id, 'link', 'https://drive.example.com/photos/inaug-selects-v2', 'Inauguration selects', 'Dropped blurry frames, added 12 crowd shots', task_id
from public.assets where name = 'Inauguration selects';
select pg_temp.link_asset('Inauguration selects', p_event => 'INAUG');
select pg_temp.link_asset('Inauguration selects', p_project => 'Incridea 2027 Aftermovie');
select pg_temp.link_asset('Inauguration selects', p_collection => 'Incridea 2027');
select pg_temp.as_user('rohan.kamath@example.com');
select pg_temp.asset('media', 'Pro Show raw footage', 'Raw footage', 'committee', array['raw', 'concert'],
  'https://drive.example.com/video/pronite-raw', null, 'All cameras, unsorted. Too large to upload: Drive only.');
select pg_temp.link_asset('Pro Show raw footage', p_event => 'PRONITE');
select pg_temp.link_asset('Pro Show raw footage', p_project => 'Incridea 2027 Aftermovie');
select pg_temp.asset('media', 'Incridea 2026 aftermovie', 'Aftermovies', 'edition', array['aftermovie', 'archive'],
  'https://youtube.example.com/watch?v=aftermovie-2026');
select public.set_asset_status((select id from public.assets where name = 'Incridea 2026 aftermovie'), 'approved');
select public.set_asset_status((select id from public.assets where name = 'Incridea 2026 aftermovie'), 'published', 'social');
select pg_temp.link_asset('Incridea 2026 aftermovie', p_collection => 'Incridea 2027');
select pg_temp.as_user('meera.pai@example.com');
select pg_temp.asset('smc', 'Robo Wars teaser cut', 'Reels', 'committee', array['reel', 'teaser'],
  'https://drive.example.com/reels/robowars-teaser', 'Edit Robo Wars teaser reel');
select pg_temp.link_asset('Robo Wars teaser cut', p_event => 'ROBOWARS');

-- ───────── Phase 6: cross-committee support requests (Brand Kit stays empty: only official material goes there) ─────────
select pg_temp.as_user('ananya.rao@example.com');
insert into public.support_requests (edition_id, from_committee_id, to_committee_id, title, description, event_id, members_needed, due_at, priority)
values (public.active_edition_id(), pg_temp.cm('smc'), pg_temp.cm('media'), 'Videographer for Robo Wars reels',
        'We need one videographer on the arena floor for vertical clips during the finals.', pg_temp.ev('ROBOWARS'), 1, now() + interval '2 days', 'high');
select public.set_request_status((select id from public.support_requests where title = 'Videographer for Robo Wars reels'), 'submitted');
select pg_temp.as_user('rohan.kamath@example.com');
select public.set_request_status((select id from public.support_requests where title = 'Videographer for Robo Wars reels'), 'accepted', 'Varun can cover the finals.');
insert into public.support_request_members (request_id, membership_id)
values ((select id from public.support_requests where title = 'Videographer for Robo Wars reels'), pg_temp.mem('varun.shetty@example.com', 'media'));
insert into public.support_requests (edition_id, from_committee_id, to_committee_id, title, description, project_id, members_needed, due_at, priority)
values (public.active_edition_id(), pg_temp.cm('media'), pg_temp.cm('digital'), 'Title cards for the aftermovie',
        'Opening and closing title cards in the edition''s type style.', pg_temp.project('Incridea 2027 Aftermovie'), 1, now() + interval '5 days', 'normal');
select public.set_request_status((select id from public.support_requests where title = 'Title cards for the aftermovie'), 'submitted');
select pg_temp.as_user('aishwarya.nair@example.com');
insert into public.support_requests (edition_id, from_committee_id, to_committee_id, title, description, members_needed, priority)
values (public.active_edition_id(), pg_temp.cm('digital'), pg_temp.cm('media'), 'Product shots for merch posters', 'Draft: still deciding which items.', 2, 'low');

select set_config('request.jwt.claims', '', false);

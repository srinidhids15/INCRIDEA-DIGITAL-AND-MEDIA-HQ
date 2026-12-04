-- RLS + workflow self-check for Phase 4 (Availability & scheduling). Fictional seed users; rolls back at the end.

begin;

insert into auth.users (id, email, raw_user_meta_data, aud, role)
values ('00000000-0000-0000-0000-0000000000f4', 'outsider@test.dev', '{"full_name":"Outsider"}', 'authenticated', 'authenticated');

create function pg_temp.pid(p_email text) returns uuid language sql security definer as $$ select id from public.profiles where email = p_email $$;
create function pg_temp.cid(p_slug text) returns uuid language sql security definer as $$ select id from public.committees where slug = p_slug $$;
create function pg_temp.ev(p_code text) returns uuid language sql security definer as $$ select id from public.events where code = p_code $$;
create function pg_temp.mid(p_email text, p_committee text) returns uuid language sql security definer as $$
  select id from public.memberships where profile_id = pg_temp.pid(p_email) and committee_id = pg_temp.cid(p_committee)
    and edition_id = public.active_edition_id()
$$;
create function pg_temp.shift(p_committee text, p_label text) returns uuid language sql security definer as $$
  select id from public.shifts where committee_id = pg_temp.cid(p_committee) and label = p_label
$$;
create function pg_temp.signup_status(p_shift uuid, p_email text, p_committee text) returns text language sql security definer as $$
  select status from public.shift_signups where shift_id = p_shift and membership_id = pg_temp.mid(p_email, p_committee)
$$;
create function pg_temp.at(p_day int, p_time text) returns timestamptz language sql as $$
  select ((((now() at time zone 'Asia/Kolkata')::date + p_day)::text || ' ' || p_time)::timestamp at time zone 'Asia/Kolkata')
$$;
-- Insert statements as text so refused() can run them.
create function pg_temp.block_sql(p_email text, p_from timestamptz, p_to timestamptz, p_reason text default 'other') returns text
language sql as $$
  select format('insert into public.unavailability (profile_id, edition_id, starts_at, ends_at, reason) values (%L, public.active_edition_id(), %L, %L, %L)',
    pg_temp.pid(p_email), p_from, p_to, p_reason)
$$;
create function pg_temp.signup_sql(p_committee text, p_label text, p_email text, p_status text default 'preferred') returns text
language sql as $$
  select format('insert into public.shift_signups (shift_id, membership_id, edition_id, committee_id, status) values (%L, %L, public.active_edition_id(), %L, %L)',
    pg_temp.shift(p_committee, p_label), pg_temp.mid(p_email, p_committee), pg_temp.cid(p_committee), p_status)
$$;
create function pg_temp.raises(label text, stmt text, fragment text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    if position(fragment in sqlerrm) = 0 then raise exception 'FAIL: % (wrong error: %)', label, sqlerrm; end if;
    raise notice 'PASS: % (refused: %)', label, left(sqlerrm, 60);
    return;
  end;
  raise exception 'FAIL: % (was allowed)', label;
end $$;
create function pg_temp.blocks_of(p_email text) returns int language sql as $$
  select count(*)::int from public.unavailability where profile_id = pg_temp.pid(p_email)
$$;

-- Another edition, for isolation checks.
insert into public.editions (name, year, is_active) values ('Incridea 2026', 2026, false);
insert into public.edition_committees (edition_id, committee_id)
select e.id, c.id from public.editions e, public.committees c where e.year = 2026 and c.slug = 'media';

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- anonymous & uninvited'; end $$;
set local role anon;
select pg_temp.ok('anon sees no availability',
  (select count(*) from public.unavailability) + (select count(*) from public.shifts) + (select count(*) from public.shift_signups)
  + (select count(*) from public.duty_status) = 0);
select pg_temp.act_as('outsider@test.dev');
select pg_temp.ok('uninvited sees no availability, shifts or statuses',
  (select count(*) from public.unavailability) + (select count(*) from public.shifts) + (select count(*) from public.shift_signups)
  + (select count(*) from public.duty_status) = 0);
select pg_temp.refused('uninvited cannot add a block, even for themselves',
  format('insert into public.unavailability (profile_id, edition_id, starts_at, ends_at) values (%L, public.active_edition_id(), now(), now() + interval ''1 hour'')',
    '00000000-0000-0000-0000-0000000000f4'));

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- member (Pooja, Media Photography Team)'; end $$;
select pg_temp.act_as('pooja.mallya@example.com');
select pg_temp.ok('member adds their own block', pg_temp.affected(pg_temp.block_sql('pooja.mallya@example.com', pg_temp.at(20, '09:00'), pg_temp.at(22, '18:00'), 'exam')) = 1);
select pg_temp.ok('member edits their own block',
  pg_temp.affected($q$update public.unavailability set note = 'Mid-sems' where profile_id = auth.uid()$q$) = 1);
select pg_temp.refused('member cannot add a block for a teammate',
  pg_temp.block_sql('lakshmi.bhandary@example.com', pg_temp.at(20, '09:00'), pg_temp.at(21, '09:00')));
select pg_temp.refused('member cannot add a block for someone in another committee',
  pg_temp.block_sql('meera.pai@example.com', pg_temp.at(20, '09:00'), pg_temp.at(21, '09:00')));
select pg_temp.raises('a block must end after it starts',
  pg_temp.block_sql('pooja.mallya@example.com', pg_temp.at(20, '09:00'), pg_temp.at(20, '08:00')), 'check constraint');
select pg_temp.raises('a block cannot span more than two months',
  pg_temp.block_sql('pooja.mallya@example.com', pg_temp.at(20, '09:00'), pg_temp.at(90, '09:00')), 'check constraint');
select pg_temp.refused('member cannot set who created a block',
  $q$update public.unavailability set created_by = null where profile_id = auth.uid()$q$);
select pg_temp.ok('member sees own team''s blocks (Lakshmi)', pg_temp.blocks_of('lakshmi.bhandary@example.com') = 1);
select pg_temp.ok('member does not see blocks outside their team (Siddharth, Neha, Manish)',
  pg_temp.blocks_of('siddharth.kini@example.com') + pg_temp.blocks_of('neha.salian@example.com') + pg_temp.blocks_of('manish.poojary@example.com') = 0);
select pg_temp.refused('member cannot delete a teammate''s block',
  $q$delete from public.unavailability where profile_id = pg_temp.pid('lakshmi.bhandary@example.com')$q$);
select pg_temp.ok('member sees every published shift in the edition', (select count(*) from public.shifts) = 7);
select pg_temp.ok('member states a shift preference', pg_temp.affected(pg_temp.signup_sql('media', 'Day 2 · Morning', 'pooja.mallya@example.com')) = 1);
select pg_temp.refused('member cannot confirm themselves on a shift',
  pg_temp.signup_sql('media', 'Day 2 · Evening', 'pooja.mallya@example.com', 'confirmed'));
select pg_temp.refused('member cannot upgrade their preference to confirmed',
  format('update public.shift_signups set status = ''confirmed'' where shift_id = %L', pg_temp.shift('media', 'Day 2 · Morning')));
select pg_temp.refused('member cannot sign a teammate up',
  pg_temp.signup_sql('media', 'Day 2 · Morning', 'lakshmi.bhandary@example.com'));
select pg_temp.refused('member cannot sign up for another committee''s shift',
  format('insert into public.shift_signups (shift_id, membership_id, edition_id, committee_id) values (%L, %L, public.active_edition_id(), %L)',
    pg_temp.shift('smc', 'Day 1 · Full day'), pg_temp.mid('pooja.mallya@example.com', 'media'), pg_temp.cid('smc')));
select pg_temp.refused('member cannot publish a shift',
  format('insert into public.shifts (edition_id, committee_id, label, starts_at, ends_at) values (public.active_edition_id(), %L, ''Sneaky'', %L, %L)',
    pg_temp.cid('media'), pg_temp.at(3, '08:00'), pg_temp.at(3, '10:00')));
select pg_temp.ok('member withdraws their own preference',
  pg_temp.affected(format('delete from public.shift_signups where shift_id = %L and membership_id = %L',
    pg_temp.shift('media', 'Day 2 · Morning'), pg_temp.mid('pooja.mallya@example.com', 'media'))) = 1);
select pg_temp.ok('member sets their live duty status',
  pg_temp.affected(format('insert into public.duty_status (profile_id, edition_id, status, venue) values (%L, public.active_edition_id(), ''on_duty'', ''Arena'')',
    pg_temp.pid('pooja.mallya@example.com'))) = 1);
select pg_temp.ok('member switches to break',
  pg_temp.affected($q$update public.duty_status set status = 'break' where profile_id = auth.uid()$q$) = 1);
select pg_temp.refused('member cannot set a teammate''s duty status',
  format('insert into public.duty_status (profile_id, edition_id, status) values (%L, public.active_edition_id(), ''off_duty'')',
    pg_temp.pid('lakshmi.bhandary@example.com')));
select pg_temp.refused('status must be on duty, break or off duty',
  $q$update public.duty_status set status = 'asleep' where profile_id = auth.uid()$q$);
select pg_temp.ok('member does not see statuses outside their team (Arjun, SMC)',
  (select count(*) from public.duty_status where profile_id = pg_temp.pid('arjun.nayak@example.com')) = 0);
select pg_temp.ok('member sees teammates'' signups but not other teams''',
  (select count(*) from public.shift_signups where membership_id = pg_temp.mid('kavya.acharya@example.com', 'media')) = 1
  and (select count(*) from public.shift_signups where membership_id = pg_temp.mid('siddharth.kini@example.com', 'media')) = 0);

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- team leader (Kavya leads Photography)'; end $$;
select pg_temp.act_as('kavya.acharya@example.com');
select pg_temp.ok('team leader sees own committee''s blocks (Siddharth, Neha)',
  pg_temp.blocks_of('siddharth.kini@example.com') = 1 and pg_temp.blocks_of('neha.salian@example.com') = 1);
select pg_temp.ok('team leader does not see other committees'' blocks (Manish, Digital)', pg_temp.blocks_of('manish.poojary@example.com') = 0);
select pg_temp.ok('team leader marks a teammate unavailable',
  pg_temp.affected(pg_temp.block_sql('lakshmi.bhandary@example.com', pg_temp.at(25, '09:00'), pg_temp.at(25, '17:00'), 'class')) = 1);
select pg_temp.refused('team leader cannot mark someone outside their team',
  pg_temp.block_sql('siddharth.kini@example.com', pg_temp.at(25, '09:00'), pg_temp.at(25, '17:00')));
select pg_temp.refused('team leader cannot confirm shifts',
  format('update public.shift_signups set status = ''confirmed'' where shift_id = %L', pg_temp.shift('media', 'Day 1 · Morning')));

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- coordinator (Karthik, SMC)'; end $$;
select pg_temp.act_as('karthik.shetty@example.com');
select pg_temp.ok('coordinator sees availability across committees',
  pg_temp.blocks_of('siddharth.kini@example.com') = 1 and pg_temp.blocks_of('manish.poojary@example.com') = 1);
select pg_temp.refused('coordinator cannot edit another committee''s member''s block',
  $q$update public.unavailability set note = 'x' where profile_id = pg_temp.pid('manish.poojary@example.com')$q$);
select pg_temp.refused('coordinator cannot publish another committee''s shifts',
  format('insert into public.shifts (edition_id, committee_id, label, starts_at, ends_at) values (public.active_edition_id(), %L, ''X'', %L, %L)',
    pg_temp.cid('media'), pg_temp.at(3, '08:00'), pg_temp.at(3, '10:00')));
select pg_temp.refused('coordinator cannot confirm another committee''s signups',
  format('update public.shift_signups set status = ''confirmed'' where shift_id = %L', pg_temp.shift('media', 'Day 1 · Morning')));
select pg_temp.ok('coordinator confirms own committee''s signup',
  pg_temp.affected(format('update public.shift_signups set status = ''confirmed'' where shift_id = %L', pg_temp.shift('smc', 'Day 1 · Full day'))) = 1);
select pg_temp.ok('confirming stamps who confirmed', (select confirmed_by from public.shift_signups where shift_id = pg_temp.shift('smc', 'Day 1 · Full day')) = auth.uid());

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- head (Rohan, Media)'; end $$;
select pg_temp.act_as('rohan.kamath@example.com');
select pg_temp.ok('head publishes a shift',
  pg_temp.affected(format('insert into public.shifts (edition_id, committee_id, label, starts_at, ends_at, capacity) values (public.active_edition_id(), %L, ''Day 3 · Morning'', %L, %L, 1)',
    pg_temp.cid('media'), pg_temp.at(5, '08:00'), pg_temp.at(5, '14:00'))) = 1);
select pg_temp.raises('a shift cannot be longer than a day',
  format('insert into public.shifts (edition_id, committee_id, label, starts_at, ends_at) values (public.active_edition_id(), %L, ''Long'', %L, %L)',
    pg_temp.cid('media'), pg_temp.at(5, '08:00'), pg_temp.at(7, '08:00')), 'check constraint');
select pg_temp.ok('head confirms a preference', pg_temp.affected(
  format('update public.shift_signups set status = ''confirmed'' where shift_id = %L and membership_id = %L',
    pg_temp.shift('media', 'Day 1 · Morning'), pg_temp.mid('pooja.mallya@example.com', 'media'))) = 1);
select pg_temp.ok('head adds someone straight to a shift', pg_temp.affected(pg_temp.signup_sql('media', 'Day 3 · Morning', 'neha.salian@example.com', 'confirmed')) = 1);
select pg_temp.raises('confirming beyond capacity is refused', pg_temp.signup_sql('media', 'Day 3 · Morning', 'aditya.rao@example.com', 'confirmed'), 'shift is full');
select pg_temp.ok('a preference beyond capacity is fine', pg_temp.affected(pg_temp.signup_sql('media', 'Day 3 · Morning', 'aditya.rao@example.com')) = 1);
select pg_temp.raises('inactive members cannot be put on a shift',
  format('insert into public.shift_signups (shift_id, membership_id, edition_id, committee_id) values (%L, %L, public.active_edition_id(), %L)',
    pg_temp.shift('smc', 'Day 1 · Full day'), pg_temp.mid('tanvi.shenoy@example.com', 'smc'), pg_temp.cid('smc')), 'Only active members');
select pg_temp.refused('signup cannot point at another edition''s membership',
  format('insert into public.shift_signups (shift_id, membership_id, edition_id, committee_id) values (%L, %L, (select id from public.editions where year = 2026), %L)',
    pg_temp.shift('media', 'Day 1 · Evening'), pg_temp.mid('kavya.acharya@example.com', 'media'), pg_temp.cid('media')));
select pg_temp.ok('head sets a member''s duty status',
  pg_temp.affected(format('insert into public.duty_status (profile_id, edition_id, status) values (%L, public.active_edition_id(), ''off_duty'')',
    pg_temp.pid('varun.shetty@example.com'))) = 1);
select pg_temp.ok('head removes a shift (signups go with it)',
  pg_temp.affected(format('delete from public.shifts where id = %L', pg_temp.shift('media', 'Day 3 · Morning'))) = 1);
select pg_temp.ok('its signups go with it', (select count(*) from public.shift_signups where membership_id = pg_temp.mid('neha.salian@example.com', 'media')) = 0);

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- clash detection uses availability'; end $$;
select pg_temp.ok('duty_conflicts reports an unavailability block (reason only)',
  exists (select 1 from public.duty_conflicts(pg_temp.mid('siddharth.kini@example.com', 'media'), pg_temp.at(4, '18:00'), pg_temp.at(4, '22:00'))
          where kind = 'unavailable' and title = 'Unavailable: travelling'));
select pg_temp.ok('no unavailability clash outside the block',
  not exists (select 1 from public.duty_conflicts(pg_temp.mid('siddharth.kini@example.com', 'media'), pg_temp.at(5, '10:00'), pg_temp.at(5, '11:00'))
              where kind = 'unavailable'));
select pg_temp.raises('a duty inside someone''s block is refused without an override',
  format($f$insert into public.event_assignments (event_id, committee_id, edition_id, membership_id, responsibility, starts_at, ends_at, assigned_by)
    values (%L, %L, public.active_edition_id(), %L, 'Drone', %L, %L, auth.uid())$f$,
    pg_temp.ev('PRONITE'), pg_temp.cid('media'), pg_temp.mid('siddharth.kini@example.com', 'media'), pg_temp.at(4, '18:30'), pg_temp.at(4, '22:30')),
  'Unavailable: travelling');
select pg_temp.ok('a head can override it with a reason',
  pg_temp.affected(format($f$insert into public.event_assignments (event_id, committee_id, edition_id, membership_id, responsibility, starts_at, ends_at, override_reason, assigned_by)
    values (%L, %L, public.active_edition_id(), %L, 'Drone', %L, %L, 'Back by 6 pm, confirmed by phone', auth.uid())$f$,
    pg_temp.ev('PRONITE'), pg_temp.cid('media'), pg_temp.mid('siddharth.kini@example.com', 'media'), pg_temp.at(4, '18:30'), pg_temp.at(4, '22:30'))) = 1);
select pg_temp.act_as('kavya.acharya@example.com');
select pg_temp.raises('a team leader cannot override a teammate''s block',
  format($f$insert into public.event_assignments (event_id, committee_id, edition_id, membership_id, team_id, responsibility, starts_at, ends_at, override_reason, assigned_by)
    values (%L, %L, public.active_edition_id(), %L, (select id from public.teams where name = 'Photography Team'), 'Photos', %L, %L, 'Please', auth.uid())$f$,
    pg_temp.ev('BOTB'), pg_temp.cid('media'), pg_temp.mid('lakshmi.bhandary@example.com', 'media'), pg_temp.at(5, '09:30'), pg_temp.at(5, '11:00')),
  'Only coordinators and heads');
select pg_temp.act_as('pooja.mallya@example.com');
select pg_temp.ok('a member cannot read others'' blocks through duty_conflicts',
  not exists (select 1 from public.duty_conflicts(pg_temp.mid('siddharth.kini@example.com', 'media'), pg_temp.at(4, '00:00'), pg_temp.at(6, '00:00'))
              where kind = 'unavailable'));

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- super admin & edition isolation'; end $$;
select pg_temp.act_as('admin@example.com');
select pg_temp.ok('super admin sees every block', (select count(*) from public.unavailability) >= 6);
select pg_temp.ok('super admin marks anyone unavailable',
  pg_temp.affected(pg_temp.block_sql('meera.pai@example.com', pg_temp.at(30, '09:00'), pg_temp.at(31, '09:00'), 'travel')) = 1);
select pg_temp.act_as('rohan.kamath@example.com');
select pg_temp.refused('nobody can add a block in an edition the person isn''t part of',
  format('insert into public.unavailability (profile_id, edition_id, starts_at, ends_at) values (%L, (select id from public.editions where year = 2026), now(), now() + interval ''1 hour'')',
    pg_temp.pid('pooja.mallya@example.com')));

rollback;

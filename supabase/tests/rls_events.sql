-- RLS + workflow self-check for Phase 3 (Events & coverage). Fictional seed users; rolls back at the end.

begin;

insert into auth.users (id, email, raw_user_meta_data, aud, role)
values ('00000000-0000-0000-0000-0000000000f2', 'outsider@test.dev', '{"full_name":"Outsider"}', 'authenticated', 'authenticated');

-- Lookups bypass RLS so a refusal is never just "couldn't find the row".
create function pg_temp.pid(p_email text) returns uuid language sql security definer as $$ select id from public.profiles where email = p_email $$;
create function pg_temp.cid(p_slug text) returns uuid language sql security definer as $$ select id from public.committees where slug = p_slug $$;
create function pg_temp.ev(p_code text) returns uuid language sql security definer as $$ select id from public.events where code = p_code $$;
create function pg_temp.mid(p_email text, p_committee text) returns uuid language sql security definer as $$
  select id from public.memberships where profile_id = pg_temp.pid(p_email) and committee_id = pg_temp.cid(p_committee)
    and edition_id = public.active_edition_id()
$$;
create function pg_temp.team(p_name text) returns uuid language sql security definer as $$ select id from public.teams where name = p_name $$;
create function pg_temp.role(p_name text) returns uuid language sql security definer as $$ select id from public.coverage_roles where name = p_name $$;
create function pg_temp.duty(p_code text, p_resp text) returns uuid language sql security definer as $$
  select id from public.event_assignments where event_id = pg_temp.ev(p_code) and responsibility = p_resp order by created_at limit 1
$$;
create function pg_temp.duty_status(p_id uuid) returns text language sql security definer as $$ select status from public.event_assignments where id = p_id $$;
create function pg_temp.notes(p_email text, p_kind text, p_event uuid) returns int language sql security definer as $$
  select count(*)::int from public.notifications where profile_id = pg_temp.pid(p_email) and kind = p_kind and event_id = p_event
$$;
create function pg_temp.logged(p_event uuid, p_action text) returns int language sql security definer as $$
  select count(*)::int from public.event_activity where event_id = p_event and action = p_action
$$;
create function pg_temp.at(p_day int, p_time text) returns timestamptz language sql as $$
  select ((((now() at time zone 'Asia/Kolkata')::date + p_day)::text || ' ' || p_time)::timestamp at time zone 'Asia/Kolkata')
$$;
-- A duty row for INSERT statements (as text so refused() can run it).
create function pg_temp.duty_sql(p_code text, p_committee text, p_member text, p_team text, p_role text,
  p_day int, p_from text, p_to text, p_location text, p_override text default null) returns text language sql as $$
  select format($f$insert into public.event_assignments (event_id, committee_id, edition_id, membership_id, team_id, role_id,
      responsibility, starts_at, ends_at, location, override_reason, assigned_by)
    values (%L, %L, public.active_edition_id(), %L, %L, %L, %L, %L, %L, %L, %L, auth.uid())$f$,
    pg_temp.ev(p_code), pg_temp.cid(p_committee), pg_temp.mid(p_member, p_committee), pg_temp.team(p_team), pg_temp.role(p_role),
    p_role, pg_temp.at(p_day, p_from), pg_temp.at(p_day, p_to), p_location, p_override)
$$;
-- Expect a statement to fail with a specific message fragment.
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

-- Another edition, for isolation checks.
insert into public.editions (name, year, is_active) values ('Incridea 2026', 2026, false);
insert into public.edition_committees (edition_id, committee_id)
select e.id, c.id from public.editions e, public.committees c where e.year = 2026 and c.slug = 'media';
insert into public.events (edition_id, code, name, status)
select id, 'OLD', 'Last year''s event', 'completed' from public.editions where year = 2026;
insert into public.event_committees (event_id, committee_id, edition_id)
select ev.id, pg_temp.cid('media'), ev.edition_id from public.events ev where ev.code = 'OLD';

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- anonymous'; end $$;
set local role anon;
select pg_temp.ok('anon sees no events, sessions or duties',
  (select count(*) from public.events) + (select count(*) from public.event_sessions) + (select count(*) from public.event_assignments) = 0);
select pg_temp.refused('anon cannot create events',
  $q$select public.create_event('ANON', 'Anon event', array[pg_temp.cid('smc')], '[{"starts_at":"2027-01-01T10:00:00Z","ends_at":"2027-01-01T11:00:00Z"}]')$q$);

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- uninvited user'; end $$;
select pg_temp.act_as('outsider@test.dev');
select pg_temp.ok('uninvited sees no events or duties',
  (select count(*) from public.events) + (select count(*) from public.event_assignments) + (select count(*) from public.event_activity) = 0);
select pg_temp.refused('uninvited cannot create events',
  $q$select public.create_event('NOPE', 'Nope event', array[pg_temp.cid('smc')], '[{"starts_at":"2027-01-01T10:00:00Z","ends_at":"2027-01-01T11:00:00Z"}]')$q$);
select pg_temp.ok('uninvited gets no conflict information',
  (select count(*) from public.duty_conflicts(pg_temp.mid('kavya.acharya@example.com', 'media'), now() - interval '10 days', now() + interval '10 days')) = 0);

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- member'; end $$;
select pg_temp.act_as('nikhil.bhat@example.com');
select pg_temp.ok('member sees every event of the edition', (select count(*) from public.events) = 8);
select pg_temp.ok('member never sees another edition''s events', not exists (select 1 from public.events where code = 'OLD'));
select pg_temp.ok('member sees the duty sheet across committees',
  exists (select 1 from public.event_assignments where committee_id = pg_temp.cid('media')));
select pg_temp.refused('member cannot create events',
  $q$select public.create_event('NIK', 'Nikhil event', array[pg_temp.cid('smc')], '[{"starts_at":"2027-01-01T10:00:00Z","ends_at":"2027-01-01T11:00:00Z"}]')$q$);
select pg_temp.refused('member cannot edit an event', $q$update public.events set venue = 'Elsewhere' where code = 'INAUG'$q$);
select pg_temp.refused('member cannot add sessions',
  format($q$insert into public.event_sessions (event_id, starts_at, ends_at) values (%L, now(), now() + interval '1 hour')$q$, pg_temp.ev('INAUG')));
select pg_temp.refused('member cannot assign duties',
  pg_temp.duty_sql('INAUG', 'smc', 'arjun.nayak@example.com', null, 'Reel recording coordination', 3, '09:30', '11:30', 'Main Stage'));
select pg_temp.refused('member cannot add requirements',
  format($q$insert into public.event_requirements (event_id, committee_id, edition_id, role_id, required_count) values (%L, %L, public.active_edition_id(), %L, 3)$q$,
    pg_temp.ev('INAUG'), pg_temp.cid('smc'), pg_temp.role('Caption writing')));
select pg_temp.refused('member cannot change a duty', format($q$update public.event_assignments set location = 'Canteen' where id = %L$q$,
  pg_temp.duty('INAUG', 'Live Instagram stories')));
select pg_temp.refused('member cannot confirm someone else''s duty', format('select public.confirm_duty(%L)', pg_temp.duty('INAUG', 'Live Instagram stories')));
select pg_temp.refused('member cannot request changes to someone else''s duty',
  format($q$insert into public.event_assignment_requests (assignment_id, kind, message, requested_by) values (%L, 'change', 'Swap please', auth.uid())$q$,
    pg_temp.duty('INAUG', 'Live Instagram stories')));
select pg_temp.ok('member cannot read others'' change requests', (select count(*) from public.event_assignment_requests) = 0);
select pg_temp.refused('member cannot add content items',
  format($q$insert into public.event_content_items (event_id, committee_id, edition_id, phase, title) values (%L, %L, public.active_edition_id(), 'during', 'Mine')$q$,
    pg_temp.ev('INAUG'), pg_temp.cid('smc')));
select pg_temp.refused('member cannot upload an event cover',
  format($q$insert into storage.objects (bucket_id, name, owner_id) values ('event-covers', %L, auth.uid()::text)$q$, pg_temp.ev('INAUG') || '/cover.png'));
select pg_temp.refused('member cannot write activity', format($q$insert into public.event_activity (event_id, action) values (%L, 'fake')$q$, pg_temp.ev('INAUG')));

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- assignee'; end $$;
select pg_temp.act_as('pooja.mallya@example.com');
select public.confirm_duty(pg_temp.duty('INAUG', 'Stage photographer'));
select pg_temp.ok('assignee confirms their own duty', pg_temp.duty_status(pg_temp.duty('INAUG', 'Stage photographer')) = 'confirmed');
select pg_temp.raises('a confirmed duty can''t be confirmed again', format('select public.confirm_duty(%L)', pg_temp.duty('INAUG', 'Stage photographer')), 'can''t be confirmed');
insert into public.event_assignment_requests (assignment_id, kind, message, requested_by)
values (pg_temp.duty('INAUG', 'Stage photographer'), 'cannot_attend', 'Family function that morning.', auth.uid());
select pg_temp.ok('a change request flags the duty', pg_temp.duty_status(pg_temp.duty('INAUG', 'Stage photographer')) = 'change_requested');
select pg_temp.ok('the committee''s coordinators and heads are told (and the team leader)',
  pg_temp.notes('rohan.kamath@example.com', 'duty_change_request', pg_temp.ev('INAUG')) >= 1
  and pg_temp.notes('ishaan.prabhu@example.com', 'duty_change_request', pg_temp.ev('INAUG')) >= 1
  and pg_temp.notes('kavya.acharya@example.com', 'duty_change_request', pg_temp.ev('INAUG')) = 1);
select pg_temp.ok('other committees'' heads are not told', pg_temp.notes('ananya.rao@example.com', 'duty_change_request', pg_temp.ev('INAUG')) = 0);
select pg_temp.refused('only one open request per duty',
  format($q$insert into public.event_assignment_requests (assignment_id, kind, message, requested_by) values (%L, 'change', 'Again', auth.uid())$q$,
    pg_temp.duty('INAUG', 'Stage photographer')));
select pg_temp.ok('assignee sees their own request', (select count(*) from public.event_assignment_requests) = 1);
select pg_temp.refused('assignee cannot resolve their own request',
  format('select public.resolve_duty_request(%L, true)', (select id from public.event_assignment_requests where requested_by = auth.uid())));

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- team leader'; end $$;
select pg_temp.act_as('kavya.acharya@example.com');
select pg_temp.ok('team leader assigns a teammate in their team',
  pg_temp.affected(pg_temp.duty_sql('BOTB', 'media', 'lakshmi.bhandary@example.com', 'Photography Team', 'Stage photographer', 5, '16:00', '20:00', 'Open Air Theatre')) = 1);
select pg_temp.refused('team leader cannot assign someone outside their team',
  pg_temp.duty_sql('BOTB', 'media', 'varun.shetty@example.com', 'Photography Team', 'Main videographer', 5, '16:00', '20:00', 'Open Air Theatre'));
select pg_temp.refused('team leader cannot assign without their team',
  pg_temp.duty_sql('BOTB', 'media', 'pooja.mallya@example.com', null, 'Main videographer', 5, '16:00', '20:00', 'Open Air Theatre'));
select pg_temp.refused('team leader cannot set coverage requirements',
  format($q$insert into public.event_requirements (event_id, committee_id, edition_id, role_id, required_count) values (%L, %L, public.active_edition_id(), %L, 2)$q$,
    pg_temp.ev('BOTB'), pg_temp.cid('media'), pg_temp.role('Candid photographer')));
select pg_temp.raises('overlapping duty is refused with a clear warning',
  pg_temp.duty_sql('ROBOWARS', 'media', 'pooja.mallya@example.com', 'Photography Team', 'Candid photographer', 3, '15:00', '16:00', 'Arena'),
  'Schedule conflict');
select pg_temp.raises('team leaders cannot override a conflict',
  pg_temp.duty_sql('ROBOWARS', 'media', 'pooja.mallya@example.com', 'Photography Team', 'Candid photographer', 3, '15:00', '16:00', 'Arena', 'Needed'),
  'Only coordinators and heads');

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- coordinator'; end $$;
select pg_temp.act_as('ishaan.prabhu@example.com');
select pg_temp.ok('coordinator adds a requirement for their committee',
  pg_temp.affected(format($q$insert into public.event_requirements (event_id, committee_id, edition_id, role_id, required_count) values (%L, %L, public.active_edition_id(), %L, 1)$q$,
    pg_temp.ev('INAUG'), pg_temp.cid('media'), pg_temp.role('Candid photographer'))) = 1);
select pg_temp.refused('coordinator cannot set another committee''s requirements',
  format($q$insert into public.event_requirements (event_id, committee_id, edition_id, role_id, required_count) values (%L, %L, public.active_edition_id(), %L, 1)$q$,
    pg_temp.ev('INAUG'), pg_temp.cid('smc'), pg_temp.role('Caption writing')));
select pg_temp.refused('coordinator cannot assign another committee''s members',
  pg_temp.duty_sql('INAUG', 'smc', 'arjun.nayak@example.com', null, 'Reel recording coordination', 3, '09:30', '11:30', 'Main Stage'));
select pg_temp.refused('a committee not taking part can''t be planned for',
  pg_temp.duty_sql('SPRINT', 'media', 'neha.salian@example.com', null, 'Photo editing', 5, '10:00', '13:00', 'Seminar Hall 2'));
select pg_temp.raises('a member on another venue at the same time is refused',
  pg_temp.duty_sql('ROBOWARS', 'media', 'kavya.acharya@example.com', null, 'Candid photographer', 3, '10:00', '11:00', 'Arena'), 'Schedule conflict');
select pg_temp.ok('the conflict check reports the venue clash',
  exists (select 1 from public.duty_conflicts(pg_temp.mid('kavya.acharya@example.com', 'media'), pg_temp.at(3, '10:00'), pg_temp.at(3, '11:00'), 'Arena')
          where kind = 'venue_clash'));
select pg_temp.ok('coordinator overrides with a recorded reason',
  pg_temp.affected(pg_temp.duty_sql('ROBOWARS', 'media', 'kavya.acharya@example.com', null, 'Candid photographer', 3, '10:00', '11:00', 'Arena',
    'Pit candids only during the break')) = 1);
select pg_temp.ok('the override is in the audit trail',
  exists (select 1 from public.event_activity where event_id = pg_temp.ev('ROBOWARS') and action = 'duty_assigned'
          and details ->> 'override' = 'Pit candids only during the break'));
select pg_temp.ok('back-to-back duties are not a conflict',
  pg_temp.affected(pg_temp.duty_sql('INAUG', 'media', 'kavya.acharya@example.com', null, 'Portrait photographer', 3, '11:30', '12:30', 'Green Room')) = 1);
select pg_temp.ok('one person may hold several roles when times don''t clash',
  (select count(*) from public.event_assignments where membership_id = pg_temp.mid('kavya.acharya@example.com', 'media')
     and event_id = pg_temp.ev('INAUG') and status <> 'cancelled') = 2);
select pg_temp.refused('reporting time after the start is rejected',
  format($q$update public.event_assignments set reporting_at = starts_at + interval '1 hour' where id = %L$q$, pg_temp.duty('INAUG', 'Main videographer')));

-- Reassign, reschedule, cancel, resolve.
update public.event_assignments set membership_id = pg_temp.mid('lakshmi.bhandary@example.com', 'media'), override_reason = null
where id = pg_temp.duty('INAUG', 'Stage photographer');
select pg_temp.ok('reassignment tells both people and is logged',
  pg_temp.notes('pooja.mallya@example.com', 'duty_reassigned', pg_temp.ev('INAUG')) = 1
  and pg_temp.notes('lakshmi.bhandary@example.com', 'duty_assigned', pg_temp.ev('INAUG')) >= 1
  and pg_temp.logged(pg_temp.ev('INAUG'), 'duty_reassigned') = 1);
update public.event_assignments set starts_at = starts_at + interval '30 minutes', ends_at = ends_at + interval '30 minutes',
  reporting_at = reporting_at + interval '30 minutes'
where id = pg_temp.duty('INAUG', 'Stage photographer');
select pg_temp.raises('moving a duty onto another of the member''s duties is refused',
  format($q$update public.event_assignments set starts_at = starts_at + interval '30 minutes', ends_at = ends_at + interval '30 minutes' where id = %L$q$,
    pg_temp.duty('INAUG', 'Gimbal operator')), 'Schedule conflict');
select pg_temp.ok('a timing change notifies the member and keeps old and new times',
  pg_temp.notes('lakshmi.bhandary@example.com', 'duty_changed', pg_temp.ev('INAUG')) = 1
  and exists (select 1 from public.event_activity where action = 'duty_rescheduled' and details ? 'from' and details ? 'to'));
update public.event_assignments set status = 'cancelled', cancelled_reason = 'Covered by the main videographer'
where id = pg_temp.duty('INAUG', 'Gimbal operator');
select pg_temp.ok('cancelling a duty notifies the member', pg_temp.notes('varun.shetty@example.com', 'duty_cancelled', pg_temp.ev('INAUG')) = 1);
select pg_temp.refused('duties are never deleted (cancel instead)', format('delete from public.event_assignments where id = %L', pg_temp.duty('INAUG', 'Main photographer')));
select public.resolve_duty_request((select id from public.event_assignment_requests where requested_by = pg_temp.pid('pooja.mallya@example.com')), true, 'Lakshmi takes it.');
select pg_temp.ok('resolving a request notifies the requester',
  pg_temp.notes('pooja.mallya@example.com', 'duty_change_approved', pg_temp.ev('INAUG')) = 1);
select pg_temp.ok('coordinator sees their committee''s requests', (select count(*) from public.event_assignment_requests) >= 1);
-- Varun's seeded open request is on the gimbal duty we just cancelled; resolving still works.
select pg_temp.ok('coordinator creates an event for their committee',
  public.create_event('MEDIAMEET', 'Media meet-up', array[pg_temp.cid('media')],
    jsonb_build_array(jsonb_build_object('starts_at', pg_temp.at(6, '17:00'), 'ends_at', pg_temp.at(6, '18:00')))) is not null);
select pg_temp.ok('coordinator edits an event their committee takes part in',
  pg_temp.affected($q$update public.events set venue_details = 'Use the side entrance' where code = 'INAUG'$q$) = 1);
select pg_temp.ok('coordinator cannot edit an event their committee isn''t part of',
  pg_temp.affected($q$update public.events set venue_details = 'x' where code = 'SPRINT'$q$) = 0);

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- heads stay in their lane'; end $$;
select pg_temp.act_as('rohan.kamath@example.com');
select pg_temp.refused('media head cannot plan social media content',
  format($q$insert into public.event_content_items (event_id, committee_id, edition_id, phase, title) values (%L, %L, public.active_edition_id(), 'during', 'Live')$q$,
    pg_temp.ev('INAUG'), pg_temp.cid('smc')));
select pg_temp.ok('media head plans equipment',
  pg_temp.affected(format($q$insert into public.event_equipment (event_id, committee_id, edition_id, item, category, source, provider) values (%L, %L, public.active_edition_id(), 'Spare batteries', 'other', 'college', 'AV room')$q$,
    pg_temp.ev('INAUG'), pg_temp.cid('media'))) = 1);
select pg_temp.refused('media head cannot change digital deliverables',
  $q$update public.event_deliverables set name = 'Changed' where committee_id = (select id from public.committees where slug = 'digital')$q$);
select pg_temp.ok('a scheduled event can''t be deleted (cancel it instead)', pg_temp.affected($q$delete from public.events where code = 'INAUG'$q$) = 0);
select pg_temp.ok('media head uploads a cover for an event they manage',
  pg_temp.affected(format($q$insert into storage.objects (bucket_id, name, owner_id) values ('event-covers', %L, auth.uid()::text)$q$, pg_temp.ev('INAUG') || '/cover.png')) = 1);
select pg_temp.refused('…but not for an event their committee isn''t part of',
  format($q$insert into storage.objects (bucket_id, name, owner_id) values ('event-covers', %L, auth.uid()::text)$q$, pg_temp.ev('SPRINT') || '/cover.png'));

select pg_temp.act_as('ananya.rao@example.com');
select pg_temp.ok('SMC head plans content',
  pg_temp.affected(format($q$insert into public.event_content_items (event_id, committee_id, edition_id, phase, title, membership_id) values (%L, %L, public.active_edition_id(), 'during', 'Crowd reactions', %L)$q$,
    pg_temp.ev('INAUG'), pg_temp.cid('smc'), pg_temp.mid('arjun.nayak@example.com', 'smc'))) = 1);
select pg_temp.refused('content can''t be given to another committee''s member',
  format($q$insert into public.event_content_items (event_id, committee_id, edition_id, phase, title, membership_id) values (%L, %L, public.active_edition_id(), 'during', 'X', %L)$q$,
    pg_temp.ev('INAUG'), pg_temp.cid('smc'), pg_temp.mid('kavya.acharya@example.com', 'media')));
select pg_temp.refused('SMC head cannot assign media duties',
  pg_temp.duty_sql('INAUG', 'media', 'neha.salian@example.com', null, 'Photo editing', 3, '12:00', '14:00', 'Media Room'));

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- task integration'; end $$;
select pg_temp.act_as('aishwarya.nair@example.com');
select pg_temp.ok('existing tasks keep working without an event',
  (select count(*) from public.tasks where event_id is null) > 0);
select pg_temp.raises('a task can''t join an event its committee isn''t part of',
  $q$update public.tasks set event_id = (select id from public.events where code = 'ROBOWARS') where title = 'Pitch deck for sponsors'$q$,
  'isn''t part of this event');
select pg_temp.ok('a task joins an event its committee is part of',
  pg_temp.affected($q$update public.tasks set event_id = (select id from public.events where code = 'SPRINT') where title = 'Pitch deck for sponsors'$q$) = 1);
select pg_temp.refused('a deliverable can''t point at another committee''s task',
  format($q$insert into public.event_deliverables (event_id, committee_id, edition_id, name, task_id) values (%L, %L, public.active_edition_id(), 'Wrong', %L)$q$,
    pg_temp.ev('INAUG'), pg_temp.cid('digital'), (select id from public.tasks where title = 'Inauguration recap reel')));
select pg_temp.ok('deliverables are traceable to their task',
  exists (select 1 from public.event_deliverables d join public.tasks t on t.id = d.task_id
          where d.name = 'Reveal poster' and t.status = 'completed' and t.event_id = d.event_id));

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- event changes and cancellation'; end $$;
select pg_temp.act_as('admin@example.com');
select pg_temp.ok('super admin sees other editions too', exists (select 1 from public.events where code = 'OLD'));
update public.events set venue = 'Indoor Auditorium' where code = 'PRONITE';
select pg_temp.ok('a venue change tells everyone on duty',
  pg_temp.notes('diya.hegde@example.com', 'event_venue_changed', pg_temp.ev('PRONITE')) = 1
  and pg_temp.notes('rohan.kamath@example.com', 'event_venue_changed', pg_temp.ev('PRONITE')) = 1);
update public.event_sessions set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour' where event_id = pg_temp.ev('PRONITE');
select pg_temp.ok('moving a session moves the event and tells those on duty',
  (select starts_at from public.events where code = 'PRONITE') = pg_temp.at(4, '19:30')
  and pg_temp.notes('diya.hegde@example.com', 'event_time_changed', pg_temp.ev('PRONITE')) = 1);
select pg_temp.ok('multi-day events span all their sessions',
  (select ends_at - starts_at from public.events where code = 'ROBOWARS') > interval '1 day');
update public.events set status = 'cancelled', cancelled_reason = 'Artist unavailable' where code = 'PRONITE';
select pg_temp.ok('cancelling an event stands down its duties and notifies',
  not exists (select 1 from public.event_assignments where event_id = pg_temp.ev('PRONITE') and status <> 'cancelled')
  and pg_temp.notes('diya.hegde@example.com', 'duty_cancelled', pg_temp.ev('PRONITE')) = 1
  and pg_temp.logged(pg_temp.ev('PRONITE'), 'status') = 1);
select pg_temp.ok('stood-down duties carry the event''s cancellation reason',
  (select bool_and(cancelled_reason = 'Event cancelled: Artist unavailable') from public.event_assignments
   where event_id = pg_temp.ev('PRONITE')));
select pg_temp.raises('no new duties on a cancelled event',
  pg_temp.duty_sql('PRONITE', 'media', 'neha.salian@example.com', null, 'Stage photographer', 4, '19:00', '20:00', 'Main Stage'), 'closed');
select pg_temp.refused('another edition''s member can''t be put on this edition''s event',
  format($q$insert into public.event_assignments (event_id, committee_id, edition_id, membership_id, responsibility, starts_at, ends_at, assigned_by)
            values (%L, %L, (select id from public.editions where year = 2026), %L, 'x', now(), now() + interval '1 hour', auth.uid())$q$,
    pg_temp.ev('OLD'), pg_temp.cid('media'), pg_temp.mid('neha.salian@example.com', 'media')));
select pg_temp.refused('a task can''t link to another edition''s event',
  $q$update public.tasks set event_id = (select id from public.events where code = 'OLD') where title = 'Inauguration highlight reel'$q$);

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- reminders'; end $$;
select pg_temp.act_as('rohan.kamath@example.com');
select pg_temp.affected(pg_temp.duty_sql('INAUG', 'media', 'neha.salian@example.com', null, 'Photo selection', 0, '23:00', '23:30', 'Media Room'));
update public.event_assignments set starts_at = now() + interval '3 hours', ends_at = now() + interval '4 hours'
where id = pg_temp.duty('INAUG', 'Photo selection');
insert into public.event_deliverables (event_id, committee_id, edition_id, name, membership_id, due_at)
values (pg_temp.ev('INAUG'), pg_temp.cid('media'), public.active_edition_id(), 'Selects for press', pg_temp.mid('neha.salian@example.com', 'media'), now() + interval '5 hours');
select pg_temp.act_as('admin@example.com');
update public.event_sessions set starts_at = now() + interval '1 day', ends_at = now() + interval '1 day 2 hours' where event_id = pg_temp.ev('INAUG');
reset role;
select set_config('request.jwt.claims', '', true);
select public.send_event_reminders();
select public.send_event_reminders();  -- second run must not duplicate
select pg_temp.ok('duty starting within 24 h reminds its member once', pg_temp.notes('neha.salian@example.com', 'duty_soon', pg_temp.ev('INAUG')) = 1);
select pg_temp.ok('deliverable due within 24 h reminds its owner once', pg_temp.notes('neha.salian@example.com', 'deliverable_due', pg_temp.ev('INAUG')) = 1);
select pg_temp.ok('unfilled mandatory roles alert that committee''s heads once',
  pg_temp.notes('ananya.rao@example.com', 'coverage_gap', pg_temp.ev('INAUG')) = 1
  and pg_temp.notes('aishwarya.nair@example.com', 'coverage_gap', pg_temp.ev('INAUG')) = 1);
select pg_temp.ok('gap alerts go to coordinators and heads only, not members',
  pg_temp.notes('diya.hegde@example.com', 'coverage_gap', pg_temp.ev('INAUG')) = 0
  and pg_temp.notes('nikhil.bhat@example.com', 'coverage_gap', pg_temp.ev('INAUG')) = 0);
select pg_temp.ok('a duty for a required role counts towards that requirement',
  (select requirement_id from public.event_assignments where id = pg_temp.duty('ROBOWARS', 'Candid photographer')) is null
  and (select requirement_id from public.event_assignments where id = pg_temp.duty('BOTB', 'Stage photographer')) is not null);
select pg_temp.ok('cancelled duties get no reminders',
  not exists (select 1 from public.notifications n join public.event_assignments a on a.event_id = n.event_id
              join public.memberships m on m.id = a.membership_id and m.profile_id = n.profile_id
              where n.kind = 'duty_soon' and a.status = 'cancelled' and not exists (
                select 1 from public.event_assignments a2 where a2.membership_id = a.membership_id and a2.event_id = a.event_id and a2.status <> 'cancelled')));

rollback;

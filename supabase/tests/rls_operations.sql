-- RLS + workflow self-check for Phase 6 (support requests, Brand Kit, analytics, activity). Rolls back at the end.

begin;

insert into auth.users (id, email, raw_user_meta_data, aud, role)
values ('00000000-0000-0000-0000-0000000000f6', 'outsider6@test.dev', '{"full_name":"Outsider"}', 'authenticated', 'authenticated');

create function pg_temp.pid(p_email text) returns uuid language sql security definer as $$ select id from public.profiles where email = p_email $$;
create function pg_temp.cid(p_slug text) returns uuid language sql security definer as $$ select id from public.committees where slug = p_slug $$;
create function pg_temp.mid(p_email text, p_committee text) returns uuid language sql security definer as $$
  select id from public.memberships where profile_id = pg_temp.pid(p_email) and committee_id = pg_temp.cid(p_committee)
    and edition_id = public.active_edition_id()
$$;
create function pg_temp.req(p_title text) returns uuid language sql security definer as $$ select id from public.support_requests where title = p_title $$;
create function pg_temp.req_status(p_title text) returns text language sql security definer as $$ select status from public.support_requests where title = p_title $$;
create function pg_temp.sees_req(p_title text) returns boolean language sql as $$ select exists (select 1 from public.support_requests where title = p_title) $$;
create function pg_temp.tsk(p_title text) returns uuid language sql security definer as $$ select id from public.tasks where title = p_title $$;
create function pg_temp.notified(p_email text, p_kind text) returns int language sql security definer as $$
  select count(*)::int from public.notifications where profile_id = pg_temp.pid(p_email) and kind = p_kind and title like '%Story frames%'
$$;
create function pg_temp.new_req(p_from text, p_to text, p_title text) returns text language sql as $$
  select format('insert into public.support_requests (edition_id, from_committee_id, to_committee_id, title) values (public.active_edition_id(), %L, %L, %L)',
    pg_temp.cid(p_from), pg_temp.cid(p_to), p_title)
$$;

-- ── seeing requests ──
select pg_temp.act_as('nikhil.bhat@example.com');
select pg_temp.ok('requesting committee member sees its request', pg_temp.sees_req('Videographer for Robo Wars reels'));
select pg_temp.ok('…but not another pair''s request', not pg_temp.sees_req('Title cards for the aftermovie'));
select pg_temp.act_as('pooja.mallya@example.com');
select pg_temp.ok('receiving committee member sees a submitted request', pg_temp.sees_req('Videographer for Robo Wars reels'));
select pg_temp.ok('…but not another committee''s draft addressed to it', not pg_temp.sees_req('Product shots for merch posters'));
select pg_temp.act_as('outsider6@test.dev');
select pg_temp.ok('outsider sees no requests', not exists (select 1 from public.support_requests));
select pg_temp.act_as('admin@example.com');
select pg_temp.ok('super admin sees every request', (select count(*) from public.support_requests) = 3);

-- ── creating ──
select pg_temp.act_as('nikhil.bhat@example.com');
select pg_temp.refused('members can''t raise requests', pg_temp.new_req('smc', 'digital', 'Need a poster'));
select pg_temp.act_as('meera.pai@example.com');
select pg_temp.refused('team leader can''t raise a request for another committee', pg_temp.new_req('media', 'digital', 'Need a poster'));
select pg_temp.refused('…nor to their own committee', pg_temp.new_req('smc', 'smc', 'Need a poster'));
select pg_temp.ok('team leader raises a request for their committee', pg_temp.affected(pg_temp.new_req('smc', 'digital', 'Story frames for Battle of Bands')) = 1);
select pg_temp.ok('new requests start as drafts', pg_temp.req_status('Story frames for Battle of Bands') = 'draft');
select pg_temp.refused('status can''t be written directly', format(
  'update public.support_requests set status = ''accepted'' where id = %L', pg_temp.req('Story frames for Battle of Bands')));
select pg_temp.refused('projects the author can''t see can''t be linked', format(
  'update public.support_requests set project_id = (select id from public.projects where name = ''Official Branding Kit'') where id = %L', pg_temp.req('Story frames for Battle of Bands')));
select pg_temp.act_as('aishwarya.nair@example.com');
select pg_temp.ok('receiving committee doesn''t see a draft', not pg_temp.sees_req('Story frames for Battle of Bands'));
select pg_temp.act_as('meera.pai@example.com');
select public.set_request_status(pg_temp.req('Story frames for Battle of Bands'), 'submitted');
select pg_temp.ok('submitting notifies the receiving head', pg_temp.notified('aishwarya.nair@example.com', 'request_submitted') = 1);
select pg_temp.refused('requester can''t accept their own request', format(
  'select public.set_request_status(%L, ''accepted'')', pg_temp.req('Story frames for Battle of Bands')));

-- ── handling ──
select pg_temp.act_as('rahul.suvarna@example.com');
select pg_temp.refused('receiving member (not coordinator) can''t accept', format(
  'select public.set_request_status(%L, ''accepted'')', pg_temp.req('Story frames for Battle of Bands')));
select pg_temp.act_as('ishaan.prabhu@example.com');
select pg_temp.refused('another committee''s coordinator can''t decide it', format(
  'select public.set_request_status(%L, ''accepted'')', pg_temp.req('Story frames for Battle of Bands')));
select pg_temp.act_as('aishwarya.nair@example.com');
select pg_temp.refused('rejecting needs a reason', format(
  'select public.set_request_status(%L, ''rejected'')', pg_temp.req('Story frames for Battle of Bands')));
select public.set_request_status(pg_temp.req('Story frames for Battle of Bands'), 'under_review', null, now() + interval '4 days');
select pg_temp.ok('receiving head can propose a deadline', (select proposed_due_at is not null from public.support_requests where id = pg_temp.req('Story frames for Battle of Bands')));
select pg_temp.refused('can''t staff before accepting', format(
  'insert into public.support_request_members (request_id, membership_id) values (%L, %L)',
  pg_temp.req('Story frames for Battle of Bands'), pg_temp.mid('harini.kotian@example.com', 'digital')));
select public.set_request_status(pg_temp.req('Story frames for Battle of Bands'), 'partially_accepted', 'Frames yes, animation no.');
select pg_temp.ok('requester is told about the decision', pg_temp.notified('meera.pai@example.com', 'request_partially_accepted') = 1);
select pg_temp.ok('head staffs the request with their member', pg_temp.affected(format(
  'insert into public.support_request_members (request_id, membership_id) values (%L, %L)',
  pg_temp.req('Story frames for Battle of Bands'), pg_temp.mid('harini.kotian@example.com', 'digital'))) = 1);
select pg_temp.ok('assigned member is notified', pg_temp.notified('harini.kotian@example.com', 'request_assigned') = 1);
select pg_temp.refused('can''t staff with another committee''s member', format(
  'insert into public.support_request_members (request_id, membership_id) values (%L, %L)',
  pg_temp.req('Story frames for Battle of Bands'), pg_temp.mid('pooja.mallya@example.com', 'media')));
select pg_temp.ok('head links a task of their own committee', pg_temp.affected(format(
  'insert into public.support_request_tasks (request_id, task_id) values (%L, %L)',
  pg_temp.req('Story frames for Battle of Bands'), pg_temp.tsk('Main event poster (A3 print)'))) = 1);
select pg_temp.refused('…but never another committee''s task', format(
  'insert into public.support_request_tasks (request_id, task_id) values (%L, %L)',
  pg_temp.req('Story frames for Battle of Bands'), pg_temp.tsk('Edit inauguration photo set')));
select pg_temp.act_as('meera.pai@example.com');
select pg_temp.ok('requester sees linked task summaries', (select count(*) from public.request_task_summaries(pg_temp.req('Story frames for Battle of Bands'))) = 1);
select pg_temp.ok('…without gaining access to the task', not exists (select 1 from public.tasks where id = pg_temp.tsk('Main event poster (A3 print)')));
select pg_temp.refused('requester can''t link tasks', format(
  'insert into public.support_request_tasks (request_id, task_id) values (%L, %L)',
  pg_temp.req('Story frames for Battle of Bands'), pg_temp.tsk('Write captions for launch week')));
select pg_temp.refused('request can''t be edited once accepted', format(
  'update public.support_requests set title = ''Changed'' where id = %L', pg_temp.req('Story frames for Battle of Bands')));
select pg_temp.ok('requester comments', pg_temp.affected(format(
  'insert into public.support_request_comments (request_id, body) values (%L, ''Thanks!'')', pg_temp.req('Story frames for Battle of Bands'))) = 1);
select pg_temp.act_as('outsider6@test.dev');
select pg_temp.refused('outsiders can''t comment', format(
  'insert into public.support_request_comments (request_id, body) values (%L, ''Hi'')', pg_temp.req('Story frames for Battle of Bands')));
select pg_temp.act_as('aishwarya.nair@example.com');
select public.set_request_status(pg_temp.req('Story frames for Battle of Bands'), 'in_progress');
select public.set_request_status(pg_temp.req('Story frames for Battle of Bands'), 'completed');
select pg_temp.ok('lifecycle reaches completed', pg_temp.req_status('Story frames for Battle of Bands') = 'completed');
select pg_temp.refused('completed requests can''t be reopened', format(
  'select public.set_request_status(%L, ''in_progress'')', pg_temp.req('Story frames for Battle of Bands')));
select pg_temp.ok('history is logged', (select count(*) from public.collab_activity where request_id = pg_temp.req('Story frames for Battle of Bands')) >= 6);
select pg_temp.act_as('meera.pai@example.com');
select pg_temp.refused('requester can''t cancel a completed request', format(
  'select public.set_request_status(%L, ''cancelled'')', pg_temp.req('Story frames for Battle of Bands')));
select pg_temp.act_as('aishwarya.nair@example.com');
select pg_temp.ok('draft owner deletes their draft', pg_temp.affected(format('delete from public.support_requests where id = %L', pg_temp.req('Product shots for merch posters'))) = 1);

-- ── Brand Kit ──
select pg_temp.act_as('rahul.suvarna@example.com');
select pg_temp.refused('Digital member can''t add brand resources', 'insert into public.brand_resources (kind, title) values (''guideline'', ''Logo spacing'')');
select pg_temp.act_as('rohan.kamath@example.com');
select pg_temp.refused('another committee''s head can''t add brand resources', 'insert into public.brand_resources (kind, title) values (''guideline'', ''Logo spacing'')');
select pg_temp.act_as('aishwarya.nair@example.com');
select pg_temp.ok('Digital head adds a draft resource', pg_temp.affected('insert into public.brand_resources (kind, title, body) values (''guideline'', ''Logo spacing'', ''Draft text'')') = 1);
select pg_temp.refused('colour codes must be valid hex', 'insert into public.brand_resources (kind, title, value) values (''colour'', ''Primary'', ''red'')');
select pg_temp.act_as('nikhil.bhat@example.com');
select pg_temp.ok('members don''t see drafts', not exists (select 1 from public.brand_resources));
select pg_temp.act_as('aishwarya.nair@example.com');
update public.brand_resources set status = 'published' where title = 'Logo spacing';
select pg_temp.ok('publishing stamps the time', (select published_at is not null from public.brand_resources where title = 'Logo spacing'));
update public.brand_resources set body = 'Final text' where title = 'Logo spacing';
select pg_temp.ok('content edits bump the version', (select version from public.brand_resources where title = 'Logo spacing') = 2);
select pg_temp.act_as('nikhil.bhat@example.com');
select pg_temp.ok('members read published resources', exists (select 1 from public.brand_resources where title = 'Logo spacing'));
select pg_temp.refused('members can''t edit them', 'update public.brand_resources set title = ''x'' where title = ''Logo spacing''');
select pg_temp.act_as('outsider6@test.dev');
select pg_temp.ok('outsiders read nothing', not exists (select 1 from public.brand_resources));
select pg_temp.act_as('aishwarya.nair@example.com');
select pg_temp.refused('Digital head can''t hard-delete', 'delete from public.brand_resources where title = ''Logo spacing''');
update public.brand_resources set status = 'archived' where title = 'Logo spacing';
select pg_temp.act_as('admin@example.com');
select pg_temp.ok('super admin deletes an archived resource', pg_temp.affected('delete from public.brand_resources where title = ''Logo spacing''') = 1);

-- ── audit history is read-only ──
select pg_temp.act_as('ananya.rao@example.com');
select pg_temp.refused('heads can''t edit task activity', 'update public.task_activity set action = ''x''');
select pg_temp.refused('…or delete it', 'delete from public.task_activity');
select pg_temp.refused('…or task status history', 'delete from public.task_status_history');
select pg_temp.refused('…or event activity', 'delete from public.event_activity');
select pg_temp.refused('…or collaboration activity', 'delete from public.collab_activity');
select pg_temp.refused('…or forge an entry', format(
  'insert into public.collab_activity (edition_id, request_id, action) values (public.active_edition_id(), %L, ''request_completed'')', pg_temp.req('Videographer for Robo Wars reels')));

-- ── analytics & feed follow RLS ──
select pg_temp.act_as('pooja.mallya@example.com');
select pg_temp.ok('media member''s task analytics cover only media', not exists (
  select 1 from public.analytics_tasks(public.active_edition_id()) where committee_id <> pg_temp.cid('media')));
select pg_temp.ok('…and add up to the tasks they can see', (select sum(total) from public.analytics_tasks(public.active_edition_id()))
  = (select count(*) from public.tasks where edition_id = public.active_edition_id()));
select pg_temp.act_as('admin@example.com');
select pg_temp.ok('super admin analytics cover all tasks', (select sum(total) from public.analytics_tasks(public.active_edition_id()))
  = (select count(*) from public.tasks where edition_id = public.active_edition_id()));
select pg_temp.ok('event coverage numbers match requirements', (select sum(required) from public.analytics_events(public.active_edition_id()))
  = (select coalesce(sum(r.required_count), 0) from public.event_requirements r join public.events e on e.id = r.event_id
     where e.edition_id = public.active_edition_id() and e.status <> 'cancelled'));
select pg_temp.ok('activity feed returns entries', (select count(*) from public.activity_feed(public.active_edition_id(), null, 20)) = 20);
select pg_temp.act_as('outsider6@test.dev');
select pg_temp.ok('outsider''s feed is empty', not exists (select 1 from public.activity_feed(public.active_edition_id())));
select pg_temp.ok('outsider''s analytics are empty', not exists (select 1 from public.analytics_members(public.active_edition_id())));

-- ── storage: request attachments and brand files ──
create function pg_temp.obj_sql(p_bucket text, p_path text) returns text language sql as $$
  select format('insert into storage.objects (bucket_id, name) values (%L, %L)', p_bucket, p_path)
$$;
select pg_temp.act_as('ananya.rao@example.com');
select pg_temp.ok('requesting head attaches a file', pg_temp.affected(pg_temp.obj_sql('requests', pg_temp.req('Videographer for Robo Wars reels') || '/brief.pdf')) = 1);
select pg_temp.act_as('pooja.mallya@example.com');
select pg_temp.ok('receiving member can read it', exists (select 1 from storage.objects where bucket_id = 'requests' and name like pg_temp.req('Videographer for Robo Wars reels') || '/%'));
select pg_temp.refused('…but a plain member can''t attach', pg_temp.obj_sql('requests', pg_temp.req('Videographer for Robo Wars reels') || '/x.pdf'));
select pg_temp.act_as('rahul.suvarna@example.com');
select pg_temp.ok('a third committee can''t read it', not exists (select 1 from storage.objects where bucket_id = 'requests'));
select pg_temp.act_as('aishwarya.nair@example.com');
insert into public.brand_resources (kind, title) values ('logo_variant', 'Storage check');
select pg_temp.ok('Digital head uploads a brand file', pg_temp.affected(pg_temp.obj_sql('brand', (select id from public.brand_resources where title = 'Storage check') || '/logo.png')) = 1);
select pg_temp.act_as('nikhil.bhat@example.com');
select pg_temp.ok('members can''t read files of a draft resource', not exists (select 1 from storage.objects where bucket_id = 'brand'));
select pg_temp.refused('members can''t upload brand files', pg_temp.obj_sql('brand', (select id from public.brand_resources limit 1) || '/x.png'));
select pg_temp.act_as('aishwarya.nair@example.com');
update public.brand_resources set status = 'published' where title = 'Storage check';
select pg_temp.act_as('nikhil.bhat@example.com');
select pg_temp.ok('…and can read them once published', exists (select 1 from storage.objects where bucket_id = 'brand'));

rollback;

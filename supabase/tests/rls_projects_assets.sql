-- RLS + workflow self-check for Phase 5 (Projects & Asset Library). Fictional seed users; rolls back at the end.

begin;

insert into auth.users (id, email, raw_user_meta_data, aud, role)
values ('00000000-0000-0000-0000-0000000000f5', 'outsider@test.dev', '{"full_name":"Outsider"}', 'authenticated', 'authenticated');

create function pg_temp.pid(p_email text) returns uuid language sql security definer as $$ select id from public.profiles where email = p_email $$;
create function pg_temp.cid(p_slug text) returns uuid language sql security definer as $$ select id from public.committees where slug = p_slug $$;
create function pg_temp.mid(p_email text, p_committee text) returns uuid language sql security definer as $$
  select id from public.memberships where profile_id = pg_temp.pid(p_email) and committee_id = pg_temp.cid(p_committee)
    and edition_id = public.active_edition_id()
$$;
create function pg_temp.prj(p_name text) returns uuid language sql security definer as $$ select id from public.projects where name = p_name $$;
create function pg_temp.ast(p_name text) returns uuid language sql security definer as $$ select id from public.assets where name = p_name $$;
create function pg_temp.tsk(p_title text) returns uuid language sql security definer as $$ select id from public.tasks where title = p_title $$;
create function pg_temp.sees_project(p_name text) returns boolean language sql as $$ select exists (select 1 from public.projects where name = p_name) $$;
create function pg_temp.sees_asset(p_name text) returns boolean language sql as $$ select exists (select 1 from public.assets where name = p_name) $$;
create function pg_temp.asset_row(p_name text) returns public.assets language sql security definer as $$ select * from public.assets where name = p_name $$;
create function pg_temp.notified(p_email text, p_kind text, p_project text) returns int language sql security definer as $$
  select count(*)::int from public.notifications where profile_id = pg_temp.pid(p_email) and kind = p_kind and project_id = pg_temp.prj(p_project)
$$;
create function pg_temp.member_sql(p_project text, p_email text, p_committee text, p_role text) returns text language sql as $$
  select format('insert into public.project_members (project_id, membership_id, committee_id, edition_id, role) values (%L, %L, %L, public.active_edition_id(), %L)',
    pg_temp.prj(p_project), pg_temp.mid(p_email, p_committee), pg_temp.cid(p_committee), p_role)
$$;

-- ── seeing projects ──
select pg_temp.act_as('pooja.mallya@example.com');
select pg_temp.ok('project viewer sees the project', pg_temp.sees_project('Incridea 2027 Aftermovie'));
select pg_temp.ok('…but not a project of another committee', not pg_temp.sees_project('Official Branding Kit'));
select pg_temp.act_as('varun.shetty@example.com');
select pg_temp.ok('committee member outside the project doesn''t see it', not pg_temp.sees_project('Incridea 2027 Aftermovie'));
select pg_temp.ok('…nor its updates', not exists (select 1 from public.project_posts));
select pg_temp.act_as('ishaan.prabhu@example.com');
select pg_temp.ok('coordinator of an invited committee sees the project', pg_temp.sees_project('Official Branding Kit'));
select pg_temp.act_as('karthik.shetty@example.com');
select pg_temp.ok('coordinator of a participating committee sees it', pg_temp.sees_project('Incridea 2027 Aftermovie'));
select pg_temp.ok('…but not projects his committee isn''t part of', not pg_temp.sees_project('Official Branding Kit'));
select pg_temp.act_as('outsider@test.dev');
select pg_temp.ok('outsider sees no projects', not exists (select 1 from public.projects));
select pg_temp.ok('outsider sees no assets', not exists (select 1 from public.assets));
select pg_temp.act_as('admin@example.com');
select pg_temp.ok('super admin sees every project', (select count(*) from public.projects) = 2);

-- ── creating ──
select pg_temp.act_as('pooja.mallya@example.com');
select pg_temp.refused('members can''t start projects', format('select public.create_project(%L, ''Side quest'')', pg_temp.cid('media')));
select pg_temp.act_as('karthik.shetty@example.com');
select pg_temp.refused('coordinator can''t start a project for another committee', format('select public.create_project(%L, ''Side quest'')', pg_temp.cid('media')));
select pg_temp.refused('projects are only created through create_project', format(
  'insert into public.projects (edition_id, committee_id, name, owner_id) values (public.active_edition_id(), %L, ''Direct'', %L)', pg_temp.cid('smc'), pg_temp.pid('karthik.shetty@example.com')));
select public.create_project(pg_temp.cid('smc'), 'Countdown campaign');
select pg_temp.ok('creator becomes owner', public.project_role(pg_temp.prj('Countdown campaign')) = 'owner');
select pg_temp.ok('lead committee joined automatically',
  (select status from public.project_committees where project_id = pg_temp.prj('Countdown campaign')) = 'joined');

-- ── committees ──
select pg_temp.act_as('kavya.acharya@example.com');
select pg_temp.refused('contributors can''t invite committees', format(
  'insert into public.project_committees (project_id, committee_id, edition_id) values (%L, %L, public.active_edition_id())', pg_temp.prj('Incridea 2027 Aftermovie'), pg_temp.cid('digital')));
select pg_temp.act_as('rohan.kamath@example.com');
select pg_temp.ok('owner invites a committee', pg_temp.affected(format(
  'insert into public.project_committees (project_id, committee_id, edition_id) values (%L, %L, public.active_edition_id())', pg_temp.prj('Incridea 2027 Aftermovie'), pg_temp.cid('digital'))) = 1);
select pg_temp.ok('invited committee''s managers are notified', pg_temp.notified('aishwarya.nair@example.com', 'project_invite', 'Incridea 2027 Aftermovie') = 1);
select pg_temp.refused('owner can''t accept on the other committee''s behalf', format(
  'update public.project_committees set status = ''joined'' where project_id = %L and committee_id = %L', pg_temp.prj('Incridea 2027 Aftermovie'), pg_temp.cid('digital')));
select pg_temp.refused('the lead committee can''t leave', format(
  'delete from public.project_committees where project_id = %L and committee_id = %L', pg_temp.prj('Incridea 2027 Aftermovie'), pg_temp.cid('media')));
select pg_temp.act_as('aishwarya.nair@example.com');
select pg_temp.refused('can''t add members before the committee joins', pg_temp.member_sql('Incridea 2027 Aftermovie', 'rahul.suvarna@example.com', 'digital', 'contributor'));
select pg_temp.ok('invited committee''s head accepts', pg_temp.affected(format(
  'update public.project_committees set status = ''joined'' where project_id = %L and committee_id = %L', pg_temp.prj('Incridea 2027 Aftermovie'), pg_temp.cid('digital'))) = 1);
select pg_temp.ok('…and staffs it from her committee', pg_temp.affected(pg_temp.member_sql('Incridea 2027 Aftermovie', 'rahul.suvarna@example.com', 'digital', 'contributor')) = 1);
select pg_temp.refused('…but can''t make anyone owner', pg_temp.member_sql('Incridea 2027 Aftermovie', 'harini.kotian@example.com', 'digital', 'owner'));
select pg_temp.ok('added member is notified', pg_temp.notified('rahul.suvarna@example.com', 'project_member', 'Incridea 2027 Aftermovie') = 1);

-- ── members ──
select pg_temp.act_as('ishaan.prabhu@example.com');
select pg_temp.refused('members must come from a joined committee', pg_temp.member_sql('Official Branding Kit', 'varun.shetty@example.com', 'media', 'contributor'));
select pg_temp.act_as('rohan.kamath@example.com');
select pg_temp.refused('the last owner can''t step down', format(
  'update public.project_members set role = ''viewer'' where membership_id = %L', pg_temp.mid('rohan.kamath@example.com', 'media')));
select pg_temp.refused('the last owner can''t be removed', format(
  'delete from public.project_members where membership_id = %L and project_id = %L', pg_temp.mid('rohan.kamath@example.com', 'media'), pg_temp.prj('Incridea 2027 Aftermovie')));
select pg_temp.refused('inactive members can''t be added', pg_temp.member_sql('Incridea 2027 Aftermovie', 'tanvi.shenoy@example.com', 'smc', 'viewer'));
select pg_temp.act_as('kavya.acharya@example.com');
select pg_temp.refused('contributors can''t add members', pg_temp.member_sql('Incridea 2027 Aftermovie', 'varun.shetty@example.com', 'media', 'viewer'));
select pg_temp.refused('contributors can''t edit project settings', format('update public.projects set status = ''on_hold'' where id = %L', pg_temp.prj('Incridea 2027 Aftermovie')));
select pg_temp.act_as('pooja.mallya@example.com');
select pg_temp.ok('a member can leave a project', pg_temp.affected(format(
  'delete from public.project_members where project_id = %L and membership_id = %L', pg_temp.prj('Incridea 2027 Aftermovie'), pg_temp.mid('pooja.mallya@example.com', 'media'))) = 1);
select pg_temp.ok('…and then no longer sees it', not pg_temp.sees_project('Incridea 2027 Aftermovie'));

-- ── tasks: project access never extends task rights ──
select pg_temp.act_as('meera.pai@example.com');
select pg_temp.ok('SMC contributor sees linked Media task summaries',
  (select count(*) from public.project_task_summaries(pg_temp.prj('Incridea 2027 Aftermovie'))) = 2);
select pg_temp.ok('…flagged as not openable', not (select bool_or(can_open) from public.project_task_summaries(pg_temp.prj('Incridea 2027 Aftermovie'))));
select pg_temp.ok('…and the Media tasks stay hidden', not exists (select 1 from public.tasks where id = pg_temp.tsk('Edit inauguration photo set')));
select pg_temp.ok('…and unchangeable', pg_temp.affected(format('update public.tasks set title = ''x'' where id = %L', pg_temp.tsk('Edit inauguration photo set'))) = 0);
select pg_temp.refused('can''t link a task you can''t see', format(
  'insert into public.project_tasks (project_id, task_id, edition_id) values (%L, %L, public.active_edition_id())', pg_temp.prj('Incridea 2027 Aftermovie'), pg_temp.tsk('Record judge interviews (Day 1)')));
select pg_temp.ok('can link own committee''s task', pg_temp.affected(format(
  'insert into public.project_tasks (project_id, task_id, edition_id) values (%L, %L, public.active_edition_id())', pg_temp.prj('Incridea 2027 Aftermovie'), pg_temp.tsk('Pro-show hype reel'))) = 1);
select pg_temp.act_as('varun.shetty@example.com');
select pg_temp.ok('outsiders get no task summaries', not exists (select 1 from public.project_task_summaries(pg_temp.prj('Incridea 2027 Aftermovie'))));

-- ── updates, comments, mentions, pins ──
select pg_temp.act_as('karthik.shetty@example.com');
select pg_temp.refused('view-only coordinators can''t post updates', format(
  'insert into public.project_posts (project_id, body) values (%L, ''hi'')', pg_temp.prj('Incridea 2027 Aftermovie')));
select pg_temp.ok('…but can comment', pg_temp.affected(format(
  'insert into public.project_comments (post_id, project_id, body) select id, project_id, ''Noted'' from public.project_posts where kind = ''announcement'' and project_id = %L', pg_temp.prj('Incridea 2027 Aftermovie'))) = 1);
select pg_temp.act_as('kavya.acharya@example.com');
select pg_temp.refused('contributors can''t post announcements', format(
  'insert into public.project_posts (project_id, kind, body) values (%L, ''announcement'', ''hi'')', pg_temp.prj('Incridea 2027 Aftermovie')));
select pg_temp.ok('contributor posts an update mentioning a member and an outsider', pg_temp.affected(format(
  'insert into public.project_posts (project_id, body, mentions) values (%L, ''Selects are in'', array[%L, %L]::uuid[])',
  pg_temp.prj('Incridea 2027 Aftermovie'), pg_temp.pid('aditya.rao@example.com'), pg_temp.pid('varun.shetty@example.com'))) = 1);
select pg_temp.ok('mentioned member is notified once (mention, not also an update)',
  pg_temp.notified('aditya.rao@example.com', 'project_mention', 'Incridea 2027 Aftermovie') = 1);
select pg_temp.ok('mentioning a non-member notifies nobody', pg_temp.notified('varun.shetty@example.com', 'project_mention', 'Incridea 2027 Aftermovie') = 0);
select pg_temp.refused('contributors can''t pin', format(
  'select public.pin_project_post(id, true) from public.project_posts where body = ''Selects are in'''));
select pg_temp.refused('can''t edit someone else''s update', 'update public.project_posts set body = ''x'' where kind = ''announcement''');
select pg_temp.act_as('rohan.kamath@example.com');
select public.pin_project_post((select id from public.project_posts where body = 'Selects are in'), true);
select pg_temp.ok('owner pins an update', (select pinned from public.project_posts where body = 'Selects are in'));

-- ── assets: visibility ──
select pg_temp.act_as('varun.shetty@example.com');
select pg_temp.ok('committee asset visible to its committee', pg_temp.sees_asset('Pro Show raw footage'));
select pg_temp.act_as('nikhil.bhat@example.com');
select pg_temp.ok('…hidden from other committees', not pg_temp.sees_asset('Pro Show raw footage'));
select pg_temp.ok('edition assets visible to every edition member', pg_temp.sees_asset('Incridea 2027 logo lockups'));
select pg_temp.ok('…and their versions', exists (select 1 from public.asset_versions where asset_id = pg_temp.ast('Incridea 2027 logo lockups')));
select pg_temp.act_as('meera.pai@example.com');
select pg_temp.ok('committee asset visible through a shared project', pg_temp.sees_asset('Pro Show raw footage'));
select pg_temp.act_as('harini.kotian@example.com');
select pg_temp.ok('restricted asset hidden from committee members', not pg_temp.sees_asset('Sponsor contract artwork'));
select pg_temp.act_as('aishwarya.nair@example.com');
select pg_temp.ok('…visible to the committee head', pg_temp.sees_asset('Sponsor contract artwork'));

-- ── assets: editing and versions ──
select pg_temp.act_as('varun.shetty@example.com');
select pg_temp.ok('members can''t edit others'' assets', pg_temp.affected(format('update public.assets set name = ''x'' where id = %L', pg_temp.ast('Pro Show raw footage'))) = 0);
select pg_temp.refused('…or add versions to them', format(
  'insert into public.asset_versions (asset_id, kind, url) values (%L, ''link'', ''https://drive.example.com/x'')', pg_temp.ast('Pro Show raw footage')));
select pg_temp.refused('can''t upload into another committee', format(
  'insert into public.assets (edition_id, committee_id, name) values (public.active_edition_id(), %L, ''Sneaky'')', pg_temp.cid('digital')));
select pg_temp.refused('status can''t be written directly', format('update public.assets set status = ''approved'' where id = %L', pg_temp.ast('Pro Show raw footage')));
select pg_temp.ok('members upload into their own committee (insert … returning)', pg_temp.affected(format(
  'insert into public.assets (edition_id, committee_id, name) values (public.active_edition_id(), %L, ''Gimbal test'') returning id', pg_temp.cid('media'))) = 1);
select pg_temp.act_as('ishaan.prabhu@example.com');
select pg_temp.ok('coordinator edits committee asset metadata', pg_temp.affected(format(
  'update public.assets set tags = array[''raw'', ''concert'', ''day2''] where id = %L', pg_temp.ast('Pro Show raw footage'))) = 1);
select pg_temp.act_as('rohan.kamath@example.com');
insert into public.asset_versions (asset_id, kind, url, note)
values (pg_temp.ast('Incridea 2026 aftermovie'), 'link', 'https://youtube.example.com/watch?v=aftermovie-2026-recut', 'Recut');
select pg_temp.ok('new version numbered and made current',
  (pg_temp.asset_row('Incridea 2026 aftermovie')).current_version = 2 and (select count(*) from public.asset_versions where asset_id = pg_temp.ast('Incridea 2026 aftermovie')) = 2);
select pg_temp.ok('a new version of an approved asset drops back to draft/internal',
  (pg_temp.asset_row('Incridea 2026 aftermovie')).status = 'draft' and (pg_temp.asset_row('Incridea 2026 aftermovie')).clearance = 'internal');
select pg_temp.refused('versions can''t be edited', format('update public.asset_versions set note = ''x'' where asset_id = %L', pg_temp.ast('Incridea 2026 aftermovie')));
select pg_temp.refused('…or deleted', format('delete from public.asset_versions where asset_id = %L', pg_temp.ast('Incridea 2026 aftermovie')));
select pg_temp.refused('approval reference must belong to the associated task', format(
  'insert into public.asset_versions (asset_id, kind, url, task_id, submission_id) values (%L, ''link'', ''https://x.example.com'', %L, (select id from public.task_submissions where task_id = %L limit 1))',
  pg_temp.ast('Inauguration selects'), pg_temp.tsk('Edit inauguration photo set'), pg_temp.tsk('Organise last year''s archive on Drive')));

-- ── assets: status follows the task workflow ──
select pg_temp.act_as('pooja.mallya@example.com');
select pg_temp.refused('task-linked assets can''t be approved by hand', format('select public.set_asset_status(%L, ''approved'')', pg_temp.ast('Inauguration selects')));
select pg_temp.act_as('rohan.kamath@example.com');
select pg_temp.refused('unapproved assets can''t be cleared for public use', format('select public.set_asset_status(%L, null, ''public'')', pg_temp.ast('Pro Show raw footage')));
select pg_temp.act_as('varun.shetty@example.com');
select pg_temp.refused('members can''t approve', format('select public.set_asset_status(%L, ''approved'')', pg_temp.ast('Pro Show raw footage')));
reset role;
update public.tasks set status = 'approved' where id = pg_temp.tsk('Edit inauguration photo set');
select pg_temp.ok('task approval approves its assets', (pg_temp.asset_row('Inauguration selects')).status = 'approved');
select pg_temp.act_as('pooja.mallya@example.com');
select public.set_asset_status(pg_temp.ast('Inauguration selects'), 'archived');
select pg_temp.ok('uploader archives', (pg_temp.asset_row('Inauguration selects')).status = 'archived');
reset role;
update public.tasks set status = 'revision_required' where id = pg_temp.tsk('Edit inauguration photo set');
select pg_temp.ok('archived assets ignore task changes', (pg_temp.asset_row('Inauguration selects')).status = 'archived');
select pg_temp.act_as('pooja.mallya@example.com');
select public.set_asset_status(pg_temp.ast('Inauguration selects'), 'restore');
select pg_temp.ok('restore re-derives status from the task', (pg_temp.asset_row('Inauguration selects')).status = 'draft');
select pg_temp.ok('archive and restore are in the history', (select count(*) from public.collab_activity
  where asset_id = pg_temp.ast('Inauguration selects') and action in ('asset_archived', 'asset_restored')) = 2);

-- ── deletion safeguards ──
select pg_temp.act_as('ishaan.prabhu@example.com');
select pg_temp.ok('coordinators can''t hard-delete', pg_temp.affected(format('delete from public.assets where id = %L', pg_temp.ast('Pro Show raw footage'))) = 0);
select pg_temp.act_as('admin@example.com');
select pg_temp.ok('super admin can''t hard-delete a live asset', pg_temp.affected(format('delete from public.assets where id = %L', pg_temp.ast('Pro Show raw footage'))) = 0);
select public.set_asset_status(pg_temp.ast('Pro Show raw footage'), 'archived');
select pg_temp.ok('…only an archived one', pg_temp.affected(format('delete from public.assets where id = %L', pg_temp.ast('Pro Show raw footage'))) = 1);

-- ── links ──
select pg_temp.act_as('meera.pai@example.com');
select pg_temp.refused('can''t link someone else''s asset', format(
  'insert into public.asset_links (asset_id, edition_id, project_id) values (%L, public.active_edition_id(), %L)', pg_temp.ast('Incridea 2027 logo lockups'), pg_temp.prj('Incridea 2027 Aftermovie')));
select pg_temp.ok('own asset links to an event', pg_temp.affected(format(
  'insert into public.asset_links (asset_id, edition_id, event_id) values (%L, public.active_edition_id(), (select id from public.events where code = ''PRONITE''))', pg_temp.ast('Robo Wars teaser cut'))) = 1);
select pg_temp.refused('…once', format(
  'insert into public.asset_links (asset_id, edition_id, event_id) values (%L, public.active_edition_id(), (select id from public.events where code = ''PRONITE''))', pg_temp.ast('Robo Wars teaser cut')));

-- ── categories & collections ──
select pg_temp.act_as('pooja.mallya@example.com');
select pg_temp.refused('members can''t add categories', 'insert into public.asset_categories (group_name, name) values (''Photography'', ''Drone'')');
select pg_temp.refused('members can''t add collections', 'insert into public.asset_collections (edition_id, name) values (public.active_edition_id(), ''Mine'')');
select pg_temp.act_as('rohan.kamath@example.com');
select pg_temp.ok('heads add categories', pg_temp.affected('insert into public.asset_categories (group_name, name) values (''Photography'', ''Drone'')') = 1);
select pg_temp.ok('heads add collections', pg_temp.affected('insert into public.asset_collections (edition_id, name) values (public.active_edition_id(), ''Day 1'')') = 1);

-- ── storage ──
select pg_temp.act_as('varun.shetty@example.com');
select pg_temp.refused('members can''t upload into others'' assets', format(
  'insert into storage.objects (bucket_id, name) values (''assets'', %L)', pg_temp.ast('Robo Wars teaser cut') || '/v2-x.png'));
select pg_temp.act_as('meera.pai@example.com');
select pg_temp.ok('uploader stores a file for her asset', pg_temp.affected(format(
  'insert into storage.objects (bucket_id, name) values (''assets'', %L)', pg_temp.ast('Robo Wars teaser cut') || '/v2-x.png')) = 1);
-- Deletes can't be tested here (storage.protect_delete blocks SQL deletes); checked through the Storage API instead.
select pg_temp.ok('…and read it back', exists (select 1 from storage.objects where bucket_id = 'assets'));
select pg_temp.act_as('varun.shetty@example.com');
select pg_temp.ok('files of hidden assets can''t be read', not exists (select 1 from storage.objects where bucket_id = 'assets'));
select pg_temp.act_as('nikhil.bhat@example.com');

-- ── activity ──
select pg_temp.ok('outsiders see no project history', not exists (select 1 from public.collab_activity where project_id = pg_temp.prj('Incridea 2027 Aftermovie')));
select pg_temp.refused('history can''t be written directly', format(
  'insert into public.collab_activity (edition_id, asset_id, action) values (public.active_edition_id(), %L, ''x'')', pg_temp.ast('Incridea 2027 logo lockups')));
select pg_temp.act_as('kavya.acharya@example.com');
select pg_temp.ok('members see who did what', (select count(*) from public.collab_activity where project_id = pg_temp.prj('Incridea 2027 Aftermovie')
  and action in ('project_created', 'committee_invited', 'member_added', 'committee_joined')) >= 4);

rollback;

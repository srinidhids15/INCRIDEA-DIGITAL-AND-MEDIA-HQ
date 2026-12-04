-- RLS + workflow self-check for Phase 2 (Tasks). Fictional seed users; rolls back at the end.

begin;

insert into auth.users (id, email, raw_user_meta_data, aud, role)
values ('00000000-0000-0000-0000-0000000000f1', 'stranger@test.dev', '{"full_name":"Stranger"}', 'authenticated', 'authenticated');

-- Lookups bypass RLS so a refusal is never just "couldn't find the row".
create function pg_temp.t(p_title text) returns uuid language sql security definer as $$ select id from public.tasks where title = p_title $$;
create function pg_temp.pid(p_email text) returns uuid language sql security definer as $$ select id from public.profiles where email = p_email $$;
create function pg_temp.mid(p_email text, p_committee text) returns uuid language sql security definer as $$
  select m.id from public.memberships m join public.committees c on c.id = m.committee_id
  where m.profile_id = pg_temp.pid(p_email) and c.slug = p_committee and m.edition_id = public.active_edition_id()
$$;
create function pg_temp.cid(p_slug text) returns uuid language sql security definer as $$ select id from public.committees where slug = p_slug $$;
create function pg_temp.team(p_name text) returns uuid language sql security definer as $$ select id from public.teams where name = p_name $$;
create function pg_temp.status(p_title text) returns text language sql security definer as $$ select status::text from public.tasks where title = p_title $$;
create function pg_temp.notes(p_email text, p_kind text, p_task uuid) returns int language sql security definer as $$
  select count(*)::int from public.notifications where profile_id = pg_temp.pid(p_email) and kind = p_kind and task_id = p_task
$$;
create function pg_temp.sub(p_title text) returns uuid language sql security definer as $$
  select s.id from public.task_submissions s where s.task_id = pg_temp.t(p_title) order by version desc limit 1
$$;
select set_config('test.smc_tasks', (select count(*) from public.tasks where committee_id = pg_temp.cid('smc'))::text, true);

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- anonymous'; end $$;
set local role anon;
select pg_temp.ok('anon sees no tasks', (select count(*) from public.tasks) = 0);
select pg_temp.ok('anon sees no assignments, comments or notifications',
  (select count(*) from public.task_assignments) + (select count(*) from public.task_comments) + (select count(*) from public.notifications) = 0);
select pg_temp.refused('anon cannot create tasks',
  $q$select public.create_task(pg_temp.cid('smc'), 'Anon task')$q$);

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- uninvited user'; end $$;
select pg_temp.act_as('stranger@test.dev');
select pg_temp.ok('uninvited sees no tasks', (select count(*) from public.tasks) = 0);
select pg_temp.ok('uninvited sees no submissions or activity',
  (select count(*) from public.task_submissions) + (select count(*) from public.task_activity) = 0);
select pg_temp.refused('uninvited cannot create a task', $q$select public.create_task(pg_temp.cid('smc'), 'Stranger task')$q$);
select pg_temp.refused('uninvited cannot comment',
  $q$insert into public.task_comments (task_id, body) values (pg_temp.t('Edit Robo Wars teaser reel'), 'hi')$q$);
select pg_temp.refused('uninvited cannot change a task''s status',
  $q$select public.set_task_status(pg_temp.t('Edit Robo Wars teaser reel'), 'cancelled')$q$);
select pg_temp.refused('uninvited cannot upload task files',
  $q$insert into storage.objects (bucket_id, name, owner_id) values ('task-files', pg_temp.t('Edit Robo Wars teaser reel') || '/x.pdf', auth.uid()::text)$q$);

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- inactive member (Tanvi, SMC)'; end $$;
select pg_temp.act_as('tanvi.shenoy@example.com');
select pg_temp.ok('inactive member sees no tasks', (select count(*) from public.tasks) = 0);

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- member (Nikhil, SMC, Reel Editing Team)'; end $$;
select pg_temp.act_as('nikhil.bhat@example.com');
select pg_temp.ok('member sees all SMC tasks', (select count(*) from public.tasks) = current_setting('test.smc_tasks')::int);
select pg_temp.ok('member sees no Media or Digital tasks',
  not exists (select 1 from public.tasks where committee_id <> pg_temp.cid('smc')));
select pg_temp.refused('member cannot create tasks', $q$select public.create_task(pg_temp.cid('smc'), 'My own task')$q$);
select pg_temp.refused('member cannot edit task details',
  $q$update public.tasks set title = 'Renamed' where id = pg_temp.t('Edit Robo Wars teaser reel')$q$);
select pg_temp.refused('member cannot write status directly',
  $q$update public.tasks set status = 'completed' where id = pg_temp.t('Edit Robo Wars teaser reel')$q$);
select pg_temp.refused('member cannot assign themselves',
  $q$insert into public.task_assignments (task_id, membership_id, edition_id, committee_id)
     select id, pg_temp.mid('nikhil.bhat@example.com','smc'), edition_id, committee_id from public.tasks where id = pg_temp.t('Captions for Day 1 schedule posts')$q$);
select pg_temp.refused('member cannot move a task they are not on',
  $q$select public.set_task_status(pg_temp.t('Trend research: audio for countdown reels'), 'blocked', 'nope')$q$);
select pg_temp.refused('member cannot skip the workflow (in progress → completed)',
  $q$select public.set_task_status(pg_temp.t('Edit Robo Wars teaser reel'), 'completed')$q$);
select pg_temp.refused('blocking needs a reason',
  $q$select public.set_task_status(pg_temp.t('Edit Robo Wars teaser reel'), 'blocked')$q$);
select public.set_task_status(pg_temp.t('Edit Robo Wars teaser reel'), 'blocked', 'Waiting on footage');
select pg_temp.ok('assignee can block own task with a reason', pg_temp.status('Edit Robo Wars teaser reel') = 'blocked');
select pg_temp.ok('reviewers are told the task is blocked', pg_temp.notes('ananya.rao@example.com', 'blocked', pg_temp.t('Edit Robo Wars teaser reel')) = 1);
select public.set_task_status(pg_temp.t('Edit Robo Wars teaser reel'), 'in_progress');
select pg_temp.ok('status history records who and why',
  exists (select 1 from public.task_status_history where task_id = pg_temp.t('Edit Robo Wars teaser reel')
          and to_status = 'blocked' and reason = 'Waiting on footage' and changed_by = auth.uid()));
select pg_temp.ok('assignee can comment on own task',
  pg_temp.affected($q$insert into public.task_comments (task_id, body, mentions) values (pg_temp.t('Edit Robo Wars teaser reel'), 'First cut uploaded soon', array[pg_temp.pid('ananya.rao@example.com')])$q$) = 1);
select pg_temp.ok('mentioned head is notified', pg_temp.notes('ananya.rao@example.com', 'mention', pg_temp.t('Edit Robo Wars teaser reel')) = 1);
select pg_temp.ok('co-assignee is notified of the comment', pg_temp.notes('meera.pai@example.com', 'comment', pg_temp.t('Edit Robo Wars teaser reel')) >= 1);
select pg_temp.refused('member cannot comment on a task they are not on',
  $q$insert into public.task_comments (task_id, body) values (pg_temp.t('Captions for Day 1 schedule posts'), 'drive-by')$q$);
select pg_temp.ok('assignee can add a reference link',
  pg_temp.affected($q$insert into public.task_attachments (task_id, kind, url, title) values (pg_temp.t('Edit Robo Wars teaser reel'), 'link', 'https://drive.example.com/raw', 'Raw footage')$q$) = 1);
select pg_temp.refused('links must be http(s)',
  $q$insert into public.task_attachments (task_id, kind, url) values (pg_temp.t('Edit Robo Wars teaser reel'), 'link', 'javascript:alert(1)')$q$);
select pg_temp.ok('assignee can upload a task file',
  pg_temp.affected($q$insert into storage.objects (bucket_id, name, owner_id) values ('task-files', pg_temp.t('Edit Robo Wars teaser reel') || '/brief.pdf', auth.uid()::text)$q$) = 1);
select pg_temp.refused('member cannot upload to another task',
  $q$insert into storage.objects (bucket_id, name, owner_id) values ('task-files', pg_temp.t('Captions for Day 1 schedule posts') || '/x.pdf', auth.uid()::text)$q$);
select pg_temp.refused('submission needs a link or file',
  $q$select public.submit_task_work(pg_temp.t('Edit Robo Wars teaser reel'), 'done', '{}')$q$);
select public.submit_task_work(pg_temp.t('Edit Robo Wars teaser reel'), 'v1 ready', array['https://drive.example.com/teaser-v1']);
select pg_temp.ok('assignee can submit work (v1)', pg_temp.status('Edit Robo Wars teaser reel') = 'submitted'
  and (select version from public.task_submissions where id = pg_temp.sub('Edit Robo Wars teaser reel')) = 1);
select pg_temp.ok('reviewer is notified of the submission', pg_temp.notes('ananya.rao@example.com', 'submitted', pg_temp.t('Edit Robo Wars teaser reel')) = 1);
select pg_temp.refused('member cannot approve their own submission',
  $q$select public.review_task_submission(pg_temp.sub('Edit Robo Wars teaser reel'), 'approved')$q$);
select pg_temp.refused('member cannot delete tasks', $q$delete from public.tasks where id = pg_temp.t('Edit Robo Wars teaser reel')$q$);
select pg_temp.ok('member sees only own notifications',
  not exists (select 1 from public.notifications where profile_id <> auth.uid()) and exists (select 1 from public.notifications));
select pg_temp.ok('member can mark a notification read',
  pg_temp.affected($q$update public.notifications set read_at = now() where profile_id = auth.uid()$q$) > 0);
select pg_temp.refused('member cannot forge notifications',
  $q$insert into public.notifications (profile_id, kind, title) values (pg_temp.pid('meera.pai@example.com'), 'x', 'fake')$q$);
select pg_temp.refused('member cannot run the reminder job', $q$select public.send_task_deadline_reminders()$q$);
select pg_temp.refused('member cannot call the internal notifier',
  $q$select public.notify(array[pg_temp.pid('meera.pai@example.com')], 'x', 'fake', pg_temp.t('Edit Robo Wars teaser reel'))$q$);

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- team leader (Meera, leads Reel Editing Team)'; end $$;
select pg_temp.act_as('meera.pai@example.com');
select pg_temp.refused('team leader who is an assignee cannot approve the work',
  $q$select public.review_task_submission(pg_temp.sub('Edit Robo Wars teaser reel'), 'approved')$q$);
select pg_temp.ok('team leader can create a task for their team with a teammate',
  public.create_task(pg_temp.cid('smc'), 'Reel: campus tour', p_team => pg_temp.team('Reel Editing Team'),
    p_assignees => array[pg_temp.mid('nikhil.bhat@example.com','smc')], p_due => now() + interval '2 days',
    p_skills => array[(select id from public.skills where name = 'Reel editing')]) is not null);
select pg_temp.ok('assignment moves the task to Assigned', pg_temp.status('Reel: campus tour') = 'assigned');
select pg_temp.ok('the only assignee is primary',
  (select is_primary from public.task_assignments where task_id = pg_temp.t('Reel: campus tour')));
select pg_temp.ok('assignee is notified', pg_temp.notes('nikhil.bhat@example.com', 'assigned', pg_temp.t('Reel: campus tour')) = 1);
select pg_temp.refused('duplicate assignment is prevented',
  $q$insert into public.task_assignments (task_id, membership_id, edition_id, committee_id)
     select id, pg_temp.mid('nikhil.bhat@example.com','smc'), edition_id, committee_id from public.tasks where id = pg_temp.t('Reel: campus tour')$q$);
select pg_temp.refused('team leader cannot assign someone outside their team',
  $q$insert into public.task_assignments (task_id, membership_id, edition_id, committee_id)
     select id, pg_temp.mid('sneha.kulkarni@example.com','smc'), edition_id, committee_id from public.tasks where id = pg_temp.t('Reel: campus tour')$q$);
select pg_temp.refused('team leader cannot create committee-wide tasks', $q$select public.create_task(pg_temp.cid('smc'), 'No team task')$q$);
select pg_temp.refused('team leader cannot create tasks for another team',
  $q$select public.create_task(pg_temp.cid('smc'), 'Other team task', p_team => pg_temp.team('Content Team'))$q$);
select pg_temp.refused('team leader cannot move a task out of their team',
  $q$update public.tasks set team_id = pg_temp.team('Content Team') where id = pg_temp.t('Reel: campus tour')$q$);
select pg_temp.ok('team leader can edit their team''s task',
  pg_temp.affected($q$update public.tasks set description = 'Golden hour shots only', priority = 'high' where id = pg_temp.t('Reel: campus tour')$q$) = 1);
select pg_temp.ok('edits are logged', exists (select 1 from public.task_activity where task_id = pg_temp.t('Reel: campus tour') and action = 'edited'));
select pg_temp.refused('team leader cannot edit another team''s task',
  $q$update public.tasks set priority = 'low' where id = pg_temp.t('Captions for Day 1 schedule posts')$q$);
select pg_temp.refused('team leader cannot delete tasks', $q$delete from public.tasks where id = pg_temp.t('Reel: campus tour')$q$);
select pg_temp.ok('team leader sees no other committee''s tasks', not exists (select 1 from public.tasks where committee_id <> pg_temp.cid('smc')));

-- Full review loop on the team leader's task (Arjun does the work).
select pg_temp.act_as('arjun.nayak@example.com');
select pg_temp.refused('assignee must accept before starting',
  $q$select public.set_task_status(pg_temp.t('Pro-show hype reel'), 'in_progress')$q$);
select public.set_task_status(pg_temp.t('Pro-show hype reel'), 'accepted');
select pg_temp.ok('accepting stamps the assignment',
  (select accepted_at is not null from public.task_assignments where task_id = pg_temp.t('Pro-show hype reel')));
select public.set_task_status(pg_temp.t('Pro-show hype reel'), 'in_progress');
select public.submit_task_work(pg_temp.t('Pro-show hype reel'), 'v1', array['https://drive.example.com/hype-v1']);
select pg_temp.act_as('meera.pai@example.com');
select pg_temp.refused('revision request needs feedback',
  $q$select public.review_task_submission(pg_temp.sub('Pro-show hype reel'), 'revision_required', ' ')$q$);
select public.review_task_submission(pg_temp.sub('Pro-show hype reel'), 'revision_required', 'Beat-sync the cuts');
select pg_temp.ok('team leader can request a revision', pg_temp.status('Pro-show hype reel') = 'revision_required');
select pg_temp.ok('assignee is told a revision is needed', pg_temp.notes('arjun.nayak@example.com', 'revision', pg_temp.t('Pro-show hype reel')) = 1);
select pg_temp.act_as('arjun.nayak@example.com');
select public.submit_task_work(pg_temp.t('Pro-show hype reel'), 'v2 beat-synced', array['https://drive.example.com/hype-v2']);
select pg_temp.ok('revised version is v2', (select version from public.task_submissions where id = pg_temp.sub('Pro-show hype reel')) = 2);
select pg_temp.act_as('meera.pai@example.com');
select pg_temp.refused('only the latest version can be reviewed',
  $q$select public.review_task_submission((select id from public.task_submissions where task_id = pg_temp.t('Pro-show hype reel') and version = 1), 'approved')$q$);
select public.set_task_status(pg_temp.t('Pro-show hype reel'), 'under_review');
select public.review_task_submission(pg_temp.sub('Pro-show hype reel'), 'approved', 'Great');
select pg_temp.ok('team leader can approve', pg_temp.status('Pro-show hype reel') = 'approved');
select pg_temp.ok('assignee is told it was approved', pg_temp.notes('arjun.nayak@example.com', 'approved', pg_temp.t('Pro-show hype reel')) = 1);
select public.set_task_status(pg_temp.t('Pro-show hype reel'), 'completed');
select pg_temp.ok('approved task can be completed',
  (select status = 'completed' and completed_at is not null from public.tasks where id = pg_temp.t('Pro-show hype reel')));
select pg_temp.ok('review history keeps both decisions',
  (select count(*) from public.task_reviews where task_id = pg_temp.t('Pro-show hype reel')) = 2);

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- coordinator (Karthik, SMC)'; end $$;
select pg_temp.act_as('karthik.shetty@example.com');
select pg_temp.ok('coordinator can assign a whole team (reviewed list) with a chosen primary',
  public.create_task(pg_temp.cid('smc'), 'Day 2 recap carousel', p_team => pg_temp.team('Content Team'),
    p_assignees => array[pg_temp.mid('sneha.kulkarni@example.com','smc'), pg_temp.mid('arjun.nayak@example.com','smc'), pg_temp.mid('diya.hegde@example.com','smc')],
    p_primary => pg_temp.mid('diya.hegde@example.com','smc'),
    p_links => '[{"url":"https://drive.example.com/day2","title":"Day 2 photos"}]') is not null);
select pg_temp.ok('three assignees, exactly one primary (Diya)',
  (select count(*) from public.task_assignments where task_id = pg_temp.t('Day 2 recap carousel')) = 3
  and (select membership_id from public.task_assignments where task_id = pg_temp.t('Day 2 recap carousel') and is_primary) = pg_temp.mid('diya.hegde@example.com','smc'));
select pg_temp.ok('reference link saved', exists (select 1 from public.task_attachments where task_id = pg_temp.t('Day 2 recap carousel') and kind = 'link'));
select pg_temp.refused('inactive members cannot be assigned',
  $q$insert into public.task_assignments (task_id, membership_id, edition_id, committee_id)
     select id, pg_temp.mid('tanvi.shenoy@example.com','smc'), edition_id, committee_id from public.tasks where id = pg_temp.t('Day 2 recap carousel')$q$);
select pg_temp.refused('members of another committee cannot be assigned',
  $q$insert into public.task_assignments (task_id, membership_id, edition_id, committee_id)
     select id, pg_temp.mid('pooja.mallya@example.com','media'), edition_id, committee_id from public.tasks where id = pg_temp.t('Day 2 recap carousel')$q$);
-- Reassign: Sneha off, Nikhil on, Nikhil becomes primary.
delete from public.task_assignments where task_id = pg_temp.t('Day 2 recap carousel') and membership_id = pg_temp.mid('sneha.kulkarni@example.com','smc');
insert into public.task_assignments (task_id, membership_id, edition_id, committee_id)
select id, pg_temp.mid('nikhil.bhat@example.com','smc'), edition_id, committee_id from public.tasks where id = pg_temp.t('Day 2 recap carousel');
select public.set_task_primary(pg_temp.t('Day 2 recap carousel'), pg_temp.mid('nikhil.bhat@example.com','smc'));
select pg_temp.ok('reassignment notifies both people',
  pg_temp.notes('sneha.kulkarni@example.com', 'unassigned', pg_temp.t('Day 2 recap carousel')) = 1
  and pg_temp.notes('nikhil.bhat@example.com', 'reassigned', pg_temp.t('Day 2 recap carousel')) = 1);
select pg_temp.ok('primary moved to Nikhil, still exactly one',
  (select count(*) from public.task_assignments where task_id = pg_temp.t('Day 2 recap carousel') and is_primary) = 1
  and (select membership_id from public.task_assignments where task_id = pg_temp.t('Day 2 recap carousel') and is_primary) = pg_temp.mid('nikhil.bhat@example.com','smc'));
select pg_temp.ok('reassignment is in the activity log',
  (select count(*) from public.task_activity where task_id = pg_temp.t('Day 2 recap carousel') and action in ('unassigned', 'assigned', 'primary')) >= 5);
update public.tasks set due_at = now() + interval '5 days' where id = pg_temp.t('Day 2 recap carousel');
select pg_temp.ok('deadline change notifies assignees and is logged',
  pg_temp.notes('diya.hegde@example.com', 'deadline', pg_temp.t('Day 2 recap carousel')) = 1
  and exists (select 1 from public.task_activity where task_id = pg_temp.t('Day 2 recap carousel') and action = 'deadline'));
select pg_temp.refused('start date cannot be after the deadline',
  $q$update public.tasks set start_on = current_date + 30 where id = pg_temp.t('Day 2 recap carousel')$q$);
select public.set_task_status(pg_temp.t('Day 2 recap carousel'), 'cancelled', 'Merged into the Day 2 reel');
select pg_temp.ok('coordinator can cancel; assignees are told',
  pg_temp.status('Day 2 recap carousel') = 'cancelled' and pg_temp.notes('nikhil.bhat@example.com', 'cancelled', pg_temp.t('Day 2 recap carousel')) = 1);
select public.set_task_status(pg_temp.t('Day 2 recap carousel'), 'backlog');
select pg_temp.ok('reopening returns it to its assignees', pg_temp.status('Day 2 recap carousel') = 'assigned');
select public.set_task_status(pg_temp.t('Captions for Day 1 schedule posts'), 'under_review');
select public.review_task_submission(pg_temp.sub('Captions for Day 1 schedule posts'), 'approved');
select pg_temp.ok('coordinator can review submissions', pg_temp.status('Captions for Day 1 schedule posts') = 'approved');
select pg_temp.refused('coordinator cannot delete tasks', $q$delete from public.tasks where id = pg_temp.t('Day 2 recap carousel')$q$);
select pg_temp.refused('coordinator cannot create Media tasks', $q$select public.create_task(pg_temp.cid('media'), 'Not my committee')$q$);
select pg_temp.refused('coordinator cannot add task categories', $q$insert into public.task_categories (committee_id, name) values (pg_temp.cid('smc'), 'Memes')$q$);

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- cross-committee member (Diya: SMC + Digital member)'; end $$;
select pg_temp.act_as('diya.hegde@example.com');
select pg_temp.ok('sees Digital tasks too', exists (select 1 from public.tasks where committee_id = pg_temp.cid('digital')));
select pg_temp.refused('but cannot manage them',
  $q$update public.tasks set priority = 'urgent' where id = pg_temp.t('Main event poster (A3 print)')$q$);
select pg_temp.ok('sees no Media tasks', not exists (select 1 from public.tasks where committee_id = pg_temp.cid('media')));

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- head (Ananya, SMC)'; end $$;
select pg_temp.act_as('ananya.rao@example.com');
select public.set_task_status(pg_temp.t('Edit Robo Wars teaser reel'), 'under_review');
select public.review_task_submission(pg_temp.sub('Edit Robo Wars teaser reel'), 'approved');
select pg_temp.ok('head approves a submission they did not make', pg_temp.status('Edit Robo Wars teaser reel') = 'approved');
select pg_temp.ok('head can add an SMC task category',
  pg_temp.affected($q$insert into public.task_categories (committee_id, name) values (pg_temp.cid('smc'), 'Memes')$q$) = 1);
select pg_temp.refused('head cannot add Media categories', $q$insert into public.task_categories (committee_id, name) values (pg_temp.cid('media'), 'Memes')$q$);
select pg_temp.ok('head can tune SMC workload bands',
  pg_temp.affected($q$update public.task_settings set normal_from = 3, high_from = 5, overloaded_from = 8 where committee_id = pg_temp.cid('smc')$q$) = 1);
select pg_temp.refused('head cannot tune Media workload bands',
  $q$update public.task_settings set normal_from = 1 where committee_id = pg_temp.cid('media')$q$);
select pg_temp.refused('dependency cycles are refused',
  $q$insert into public.task_dependencies (task_id, depends_on_id) values (pg_temp.t('Reel: campus tour'), pg_temp.t('Pro-show hype reel')),
                                                                         (pg_temp.t('Pro-show hype reel'), pg_temp.t('Reel: campus tour'))$q$);
select pg_temp.ok('head can delete an SMC task',
  pg_temp.affected($q$delete from public.tasks where id = pg_temp.t('Day 2 recap carousel')$q$) = 1);
select pg_temp.refused('head cannot touch Media tasks', $q$delete from public.tasks where id = pg_temp.t('Edit inauguration photo set')$q$);

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- super admin'; end $$;
select pg_temp.act_as('admin@example.com');
create function pg_temp.all_tasks() returns int language sql security definer as $$ select count(*)::int from public.tasks $$;
select pg_temp.ok('super admin sees every task', (select count(*) from public.tasks) = pg_temp.all_tasks());
select pg_temp.ok('super admin sees all three committees', (select count(distinct committee_id) from public.tasks) = 3);
select pg_temp.ok('super admin can create a Media task',
  public.create_task(pg_temp.cid('media'), 'Drone test flight', p_assignees => array[pg_temp.mid('siddharth.kini@example.com','media')]) is not null);
select public.set_task_status(pg_temp.t('Drone test flight'), 'cancelled');
select pg_temp.ok('super admin can cancel any task', pg_temp.status('Drone test flight') = 'cancelled');

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- deadline reminders (system job)'; end $$;
reset role;
select set_config('request.jwt.claims', '', true);
delete from public.notifications where kind in ('due_soon', 'overdue');
select public.send_task_deadline_reminders();
select public.send_task_deadline_reminders();  -- second run must not duplicate
select pg_temp.ok('overdue task notifies its assignee once',
  pg_temp.notes('diya.hegde@example.com', 'overdue', pg_temp.t('Trend research: audio for countdown reels')) = 1);
select pg_temp.ok('due-soon reminder for tasks due within 24 h',
  pg_temp.notes('meera.pai@example.com', 'due_soon', pg_temp.t('Edit Robo Wars teaser reel')) = 0  -- approved: no reminder
  and pg_temp.notes('manish.poojary@example.com', 'overdue', pg_temp.t('Sponsor thank-you creatives')) + pg_temp.notes('manish.poojary@example.com', 'due_soon', pg_temp.t('Sponsor thank-you creatives')) = 1);
select pg_temp.ok('a passed deadline never completes the task', pg_temp.status('Trend research: audio for countdown reels') = 'in_progress');
select pg_temp.ok('completed / cancelled tasks get no reminders',
  not exists (select 1 from public.notifications n join public.tasks t on t.id = n.task_id
              where n.kind in ('due_soon', 'overdue') and t.status in ('completed', 'cancelled', 'approved')));

rollback;

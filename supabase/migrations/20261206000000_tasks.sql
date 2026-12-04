-- Phase 2: Tasks & work allocation. Forward-only; builds on core + people.
-- Adds: task categories, tasks, assignments (many, one primary), required skills, dependencies,
-- comments, attachments, submissions, reviews, status history, activity, notifications,
-- workload thresholds, deadline reminders, private task-file storage, and their RLS.
--
-- Rules of the road:
--  * Status never changes by a plain UPDATE: set_task_status / submit_task_work / review_task_submission
--    check who may move a task where (mirrored for the UI in src/lib/tasks/workflow.ts).
--  * History (status, activity) and notifications are written by triggers, so every path records them.

-- ───────────────────────── Types ─────────────────────────
create type public.task_status as enum (
  'backlog', 'assigned', 'accepted', 'in_progress', 'blocked',
  'submitted', 'under_review', 'revision_required', 'approved', 'completed', 'cancelled'
);
create type public.task_priority as enum ('low', 'normal', 'high', 'urgent');

-- ───────────────────────── Tables ─────────────────────────
create table public.task_categories (
  id            uuid primary key default gen_random_uuid(),
  committee_id  uuid not null references public.committees (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 60),
  sort_order    int not null default 0,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  unique (committee_id, name),
  unique (id, committee_id)
);

create table public.tasks (
  id                 uuid primary key default gen_random_uuid(),
  edition_id         uuid not null,
  committee_id       uuid not null references public.committees (id),
  team_id            uuid,
  category_id        uuid,
  title              text not null check (char_length(title) between 3 and 160),
  description        text check (char_length(description) <= 5000),
  deliverables       text check (char_length(deliverables) <= 2000),
  instructions       text check (char_length(instructions) <= 2000),
  priority           public.task_priority not null default 'normal',
  status             public.task_status not null default 'backlog',
  start_on           date,
  due_at             timestamptz,
  blocked_reason     text check (char_length(blocked_reason) <= 300),
  created_by         uuid default auth.uid() references public.profiles (id) on delete set null,
  assigned_by        uuid references public.profiles (id) on delete set null,
  status_changed_at  timestamptz not null default now(),
  submitted_at       timestamptz,
  approved_at        timestamptz,
  completed_at       timestamptz,
  cancelled_at       timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  foreign key (edition_id, committee_id) references public.edition_committees on delete cascade,
  foreign key (team_id, edition_id, committee_id)
    references public.teams (id, edition_id, committee_id) on delete set null (team_id),
  foreign key (category_id, committee_id)
    references public.task_categories (id, committee_id) on delete set null (category_id),
  unique (id, edition_id, committee_id),
  -- Dates are calendar days in India; the deadline can't come before the start.
  check (start_on is null or due_at is null or start_on <= (due_at at time zone 'Asia/Kolkata')::date)
);
create index tasks_scope on public.tasks (edition_id, committee_id, status);
create index tasks_team on public.tasks (team_id) where team_id is not null;
create index tasks_due on public.tasks (due_at) where status not in ('completed', 'cancelled');
create index tasks_category on public.tasks (category_id);
create index tasks_created_by on public.tasks (created_by);
create index tasks_assigned_by on public.tasks (assigned_by);

create trigger tasks_updated_at before update on public.tasks
  for each row execute function public.set_updated_at();

-- Assignees are memberships in the task's committee, so a person can't be assigned twice
-- and can't be assigned work in a committee they don't belong to.
create table public.task_assignments (
  task_id        uuid not null,
  membership_id  uuid not null,
  edition_id     uuid not null,
  committee_id   uuid not null,
  is_primary     boolean not null default false,
  assigned_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  assigned_at    timestamptz not null default now(),
  accepted_at    timestamptz,
  primary key (task_id, membership_id),
  foreign key (task_id, edition_id, committee_id)
    references public.tasks (id, edition_id, committee_id) on delete cascade,
  foreign key (membership_id, edition_id, committee_id)
    references public.memberships (id, edition_id, committee_id) on delete cascade
);
create unique index task_assignments_one_primary on public.task_assignments (task_id) where is_primary;
create index task_assignments_membership on public.task_assignments (membership_id);
create index task_assignments_assigned_by on public.task_assignments (assigned_by);

create table public.task_skills (
  task_id   uuid not null references public.tasks (id) on delete cascade,
  skill_id  uuid not null references public.skills (id) on delete restrict,
  primary key (task_id, skill_id)
);
create index task_skills_skill on public.task_skills (skill_id);

create table public.task_dependencies (
  task_id        uuid not null references public.tasks (id) on delete cascade,
  depends_on_id  uuid not null references public.tasks (id) on delete cascade,
  created_by     uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  primary key (task_id, depends_on_id),
  check (task_id <> depends_on_id)
);
create index task_dependencies_depends_on on public.task_dependencies (depends_on_id);
create index task_dependencies_created_by on public.task_dependencies (created_by);

create table public.task_comments (
  id          uuid primary key default gen_random_uuid(),
  task_id     uuid not null references public.tasks (id) on delete cascade,
  parent_id   uuid references public.task_comments (id) on delete cascade,
  author_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 4000),
  mentions    uuid[] not null default '{}',
  created_at  timestamptz not null default now(),
  edited_at   timestamptz
);
create index task_comments_task on public.task_comments (task_id, created_at);
create index task_comments_parent on public.task_comments (parent_id);
create index task_comments_author on public.task_comments (author_id);

create table public.task_submissions (
  id            uuid primary key default gen_random_uuid(),
  task_id       uuid not null references public.tasks (id) on delete cascade,
  version       int not null,
  note          text check (char_length(note) <= 2000),
  links         text[] not null default '{}',
  submitted_by  uuid references public.profiles (id) on delete set null,
  submitted_at  timestamptz not null default now(),
  unique (task_id, version)
);
create index task_submissions_submitted_by on public.task_submissions (submitted_by);

create table public.task_reviews (
  id             uuid primary key default gen_random_uuid(),
  submission_id  uuid not null references public.task_submissions (id) on delete cascade,
  task_id        uuid not null references public.tasks (id) on delete cascade,
  reviewer_id    uuid references public.profiles (id) on delete set null,
  decision       text not null check (decision in ('approved', 'revision_required')),
  feedback       text check (char_length(feedback) <= 2000),
  created_at     timestamptz not null default now(),
  check (decision = 'approved' or coalesce(char_length(trim(feedback)), 0) > 0)
);
create index task_reviews_task on public.task_reviews (task_id);
create index task_reviews_submission on public.task_reviews (submission_id);
create index task_reviews_reviewer on public.task_reviews (reviewer_id);

-- Small files only (images, PDFs ≤ 10 MB in a private bucket). Footage and big exports go in as links.
create table public.task_attachments (
  id             uuid primary key default gen_random_uuid(),
  task_id        uuid not null references public.tasks (id) on delete cascade,
  submission_id  uuid references public.task_submissions (id) on delete set null,
  kind           text not null check (kind in ('link', 'file')),
  title          text check (char_length(title) <= 160),
  url            text check (url ~ '^https?://' and char_length(url) <= 1000),
  storage_path   text,
  mime_type      text,
  size_bytes     int check (size_bytes between 1 and 10485760),
  added_by       uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at     timestamptz not null default now(),
  check (
    (kind = 'link' and url is not null and storage_path is null)
    or (kind = 'file' and url is null and storage_path like task_id::text || '/%' and mime_type is not null)
  )
);
create index task_attachments_task on public.task_attachments (task_id);
create index task_attachments_submission on public.task_attachments (submission_id);
create index task_attachments_added_by on public.task_attachments (added_by);

create table public.task_status_history (
  id           bigint generated always as identity primary key,
  task_id      uuid not null references public.tasks (id) on delete cascade,
  from_status  public.task_status,
  to_status    public.task_status not null,
  reason       text,
  changed_by   uuid references public.profiles (id) on delete set null,
  changed_at   timestamptz not null default now()
);
create index task_status_history_task on public.task_status_history (task_id, changed_at);
create index task_status_history_changed_by on public.task_status_history (changed_by);

-- Everything else that happens to a task (edits, deadline moves, (re)assignment, submissions, reviews…).
create table public.task_activity (
  id          bigint generated always as identity primary key,
  task_id     uuid not null references public.tasks (id) on delete cascade,
  actor_id    uuid references public.profiles (id) on delete set null,
  action      text not null,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index task_activity_task on public.task_activity (task_id, created_at);
create index task_activity_actor on public.task_activity (actor_id);

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  kind        text not null,
  title       text not null,
  body        text,
  link        text,
  task_id     uuid references public.tasks (id) on delete cascade,
  actor_id    uuid references public.profiles (id) on delete set null,
  dedupe_key  text,  -- reminders: one per task + deadline
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_inbox on public.notifications (profile_id, created_at desc);
create unique index notifications_dedupe on public.notifications (profile_id, dedupe_key) where dedupe_key is not null;
create index notifications_task on public.notifications (task_id);
create index notifications_actor on public.notifications (actor_id);

-- Workload bands per committee: active tasks < normal_from = spare capacity, ≥ overloaded_from = overloaded.
create table public.task_settings (
  committee_id     uuid primary key references public.committees (id) on delete cascade,
  normal_from      int not null default 2,
  high_from        int not null default 4,
  overloaded_from  int not null default 6,
  check (0 < normal_from and normal_from < high_from and high_from < overloaded_from and overloaded_from <= 50)
);
insert into public.task_settings (committee_id) select id from public.committees;

-- ───────────────────────── Permission helpers ─────────────────────────
-- Manage = create, edit, assign, cancel: coordinators+ of the committee, or the leader of the task's team.
create function public.can_manage_tasks(p_committee uuid, p_team uuid, p_edition uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_role_at_least(p_committee, 'coordinator', p_edition)
      or (p_team is not null and public.leads_team(p_team))
$$;

-- View: any active member of the task's committee (this edition) or a super admin.
create function public.can_view_tasks(p_committee uuid, p_edition uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_super_admin() or public.my_role(p_committee, p_edition) is not null
$$;

create function public.can_view_task(p_task uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tasks t where t.id = p_task and public.can_view_tasks(t.committee_id, t.edition_id))
$$;

create function public.can_manage_task(p_task uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tasks t where t.id = p_task and public.can_manage_tasks(t.committee_id, t.team_id, t.edition_id))
$$;

create function public.is_task_assignee(p_task uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.task_assignments a
    join public.memberships m on m.id = a.membership_id
    where a.task_id = p_task and m.profile_id = auth.uid() and m.status = 'active'
  )
$$;

-- Reviewer: a manager who is not doing the work (nobody approves their own submission).
create function public.can_review_task(p_task uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.can_manage_task(p_task) and not public.is_task_assignee(p_task)
$$;

-- Participants may comment and attach files: assignees and managers.
create function public.can_participate_task(p_task uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_task_assignee(p_task) or public.can_manage_task(p_task)
$$;

-- A manager may assign a membership: coordinators+ anyone active in the committee; team leaders only their teammates.
create function public.can_assign(p_task uuid, p_membership uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tasks t
    join public.memberships m on m.id = p_membership
      and m.edition_id = t.edition_id and m.committee_id = t.committee_id and m.status = 'active'
    where t.id = p_task and t.status not in ('completed', 'cancelled')
      and (
        public.has_role_at_least(t.committee_id, 'coordinator', t.edition_id)
        or (t.team_id is not null and public.leads_team(t.team_id)
            and exists (select 1 from public.team_members tm where tm.team_id = t.team_id and tm.membership_id = p_membership))
      )
  )
$$;

-- The transition table. Kept in sync with src/lib/tasks/workflow.ts (the UI's copy).
-- who: 'assignee' | 'manager' | 'reviewer' | 'either' (assignee or manager).
-- submitted / approved / revision_required are reached only through submit_task_work / review_task_submission.
create function public.task_transition_allowed(
  p_from public.task_status, p_to public.task_status, p_assignee boolean, p_manager boolean, p_reviewer boolean
) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when p_to = 'cancelled' then p_manager and p_from not in ('completed', 'cancelled')
    else exists (
      select 1 from (values
        ('backlog'::public.task_status,       'assigned'::public.task_status,     'manager'),
        ('assigned',          'accepted',          'assignee'),
        ('accepted',          'in_progress',       'either'),
        ('accepted',          'blocked',           'either'),
        ('in_progress',       'blocked',           'either'),
        ('revision_required', 'blocked',           'either'),
        ('blocked',           'in_progress',       'either'),
        ('revision_required', 'in_progress',       'either'),
        ('submitted',         'under_review',      'reviewer'),
        ('approved',          'completed',         'manager'),
        ('cancelled',         'backlog',           'manager')
      ) r(f, t, who)
      where r.f = p_from and r.t = p_to and case r.who
        when 'assignee' then p_assignee
        when 'manager'  then p_manager
        when 'reviewer' then p_reviewer
        else p_assignee or p_manager
      end
    )
  end
$$;

-- ───────────────────────── Notifications helper ─────────────────────────
-- Internal: called from triggers/definer functions only. Never notifies the person who acted.
create function public.notify(
  p_recipients uuid[], p_kind text, p_title text, p_task uuid, p_body text default null, p_dedupe text default null
) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (profile_id, kind, title, body, link, task_id, actor_id, dedupe_key)
  select distinct r, p_kind, p_title, left(p_body, 300), '/tasks/' || p_task, p_task, auth.uid(), p_dedupe
  from unnest(p_recipients) r
  where r is not null and r is distinct from auth.uid()
  on conflict (profile_id, dedupe_key) where dedupe_key is not null do nothing
$$;

create function public.task_assignee_profiles(p_task uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.profile_id), '{}') from public.task_assignments a
  join public.memberships m on m.id = a.membership_id where a.task_id = p_task
$$;

-- Who reviews: the task's creator and its team's leader (excluding whoever is doing the work).
create function public.task_reviewer_profiles(p_task uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct p), '{}') from (
    select t.created_by p from public.tasks t where t.id = p_task
    union
    select lm.profile_id from public.tasks t
    join public.teams tm on tm.id = t.team_id
    join public.memberships lm on lm.id = tm.lead_membership_id and lm.status = 'active'
    where t.id = p_task
  ) x where p is not null and not (p = any (public.task_assignee_profiles(p_task)))
$$;

create function public.log_task(p_task uuid, p_action text, p_details jsonb default '{}') returns void
language sql security definer set search_path = '' as $$
  insert into public.task_activity (task_id, actor_id, action, details) values (p_task, auth.uid(), p_action, p_details)
$$;

-- ───────────────────────── Triggers ─────────────────────────
-- Status bookkeeping (timestamps) before the row is written.
create function public.tasks_status_stamps() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    new.status_changed_at := now();
    if new.status = 'submitted' then new.submitted_at := now(); end if;
    if new.status = 'approved' then new.approved_at := now(); end if;
    if new.status = 'completed' then new.completed_at := now(); end if;
    if new.status = 'cancelled' then new.cancelled_at := now(); end if;
    if old.status = 'cancelled' then new.cancelled_at := null; end if;
    if new.status <> 'blocked' then new.blocked_reason := null; end if;
  end if;
  return new;
end $$;
create trigger tasks_status_stamps before update on public.tasks
  for each row execute function public.tasks_status_stamps();

create function public.tasks_after_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_assignees uuid[] := public.task_assignee_profiles(new.id);
  v_reason    text := nullif(current_setting('app.status_reason', true), '');
  v_changed   text[];
begin
  if tg_op = 'INSERT' then
    insert into public.task_status_history (task_id, from_status, to_status, changed_by) values (new.id, null, new.status, auth.uid());
    perform public.log_task(new.id, 'created');
    return null;
  end if;

  if new.status is distinct from old.status then
    insert into public.task_status_history (task_id, from_status, to_status, reason, changed_by)
    values (new.id, old.status, new.status, v_reason, auth.uid());
    case new.status
      when 'submitted' then
        perform public.notify(public.task_reviewer_profiles(new.id), 'submitted', 'Work submitted for review', new.id, new.title);
      when 'revision_required' then
        perform public.notify(v_assignees, 'revision', 'Revision requested', new.id, new.title);
      when 'approved' then
        perform public.notify(v_assignees, 'approved', 'Your work was approved', new.id, new.title);
      when 'completed' then
        perform public.notify(v_assignees, 'completed', 'Task completed', new.id, new.title);
      when 'cancelled' then
        perform public.notify(v_assignees, 'cancelled', 'Task cancelled', new.id, new.title);
      when 'blocked' then
        perform public.notify(public.task_reviewer_profiles(new.id), 'blocked', 'Task blocked', new.id,
          new.title || coalesce(': ' || new.blocked_reason, ''));
      else null;
    end case;
  end if;

  if new.due_at is distinct from old.due_at then
    perform public.log_task(new.id, 'deadline', jsonb_build_object('from', old.due_at, 'to', new.due_at));
    perform public.notify(v_assignees, 'deadline', 'Deadline changed', new.id, new.title);
  end if;
  if new.priority is distinct from old.priority then
    perform public.log_task(new.id, 'priority', jsonb_build_object('from', old.priority, 'to', new.priority));
  end if;
  if new.team_id is distinct from old.team_id then
    perform public.log_task(new.id, 'team', jsonb_build_object('from', old.team_id, 'to', new.team_id));
  end if;
  v_changed := array_remove(array[
    case when new.title is distinct from old.title then 'title' end,
    case when new.description is distinct from old.description then 'description' end,
    case when new.deliverables is distinct from old.deliverables then 'deliverables' end,
    case when new.instructions is distinct from old.instructions then 'instructions' end,
    case when new.category_id is distinct from old.category_id then 'category' end,
    case when new.start_on is distinct from old.start_on then 'start date' end
  ], null);
  if cardinality(v_changed) > 0 then
    perform public.log_task(new.id, 'edited', jsonb_build_object('fields', v_changed));
  end if;
  return null;
end $$;
create trigger tasks_after_write after insert or update on public.tasks
  for each row execute function public.tasks_after_write();

-- Assignments: only active members; first assignee becomes primary; backlog → assigned; notify; log.
create function public.task_assignments_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.memberships where id = new.membership_id and status = 'active') then
    raise exception 'Only active members can be assigned.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.task_assignments where task_id = new.task_id and is_primary) then
    new.is_primary := true;
  end if;
  return new;
end $$;
create trigger task_assignments_before_insert before insert on public.task_assignments
  for each row execute function public.task_assignments_before_insert();

create function public.task_assignments_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_task    public.tasks;
  v_profile uuid;
begin
  select * into v_task from public.tasks where id = coalesce(new.task_id, old.task_id);
  if v_task.id is null then return null; end if;  -- task itself is being deleted
  select profile_id into v_profile from public.memberships where id = coalesce(new.membership_id, old.membership_id);

  if tg_op = 'INSERT' then
    perform public.log_task(v_task.id, 'assigned', jsonb_build_object('profile', v_profile, 'primary', new.is_primary));
    perform public.notify(array[v_profile],
      case when exists (select 1 from public.task_activity where task_id = v_task.id and action = 'unassigned') then 'reassigned' else 'assigned' end,
      'New assignment', v_task.id, v_task.title);
    if v_task.status = 'backlog' then
      update public.tasks set status = 'assigned', assigned_by = coalesce(assigned_by, auth.uid()) where id = v_task.id;
    end if;
  elsif tg_op = 'DELETE' then
    perform public.log_task(v_task.id, 'unassigned', jsonb_build_object('profile', v_profile));
    if v_task.status not in ('completed', 'cancelled') then
      perform public.notify(array[v_profile], 'unassigned', 'Removed from a task', v_task.id, v_task.title);
    end if;
    if old.is_primary then  -- someone else takes over as primary
      update public.task_assignments set is_primary = true
      where task_id = v_task.id and membership_id = (
        select membership_id from public.task_assignments where task_id = v_task.id order by assigned_at, membership_id limit 1);
    end if;
    if v_task.status = 'assigned' and not exists (select 1 from public.task_assignments where task_id = v_task.id) then
      update public.tasks set status = 'backlog' where id = v_task.id;
    end if;
  elsif tg_op = 'UPDATE' and new.is_primary and not old.is_primary then
    perform public.log_task(v_task.id, 'primary', jsonb_build_object('profile', v_profile));
  end if;
  return null;
end $$;
create trigger task_assignments_after after insert or delete or update of is_primary on public.task_assignments
  for each row execute function public.task_assignments_after();

-- Comments: replies stay one level deep on the same task; notify participants and mentions.
create function public.task_comments_check() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.parent_id is not null and not exists (
    select 1 from public.task_comments p where p.id = new.parent_id and p.task_id = new.task_id and p.parent_id is null
  ) then
    raise exception 'Replies must answer a top-level comment on the same task.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger task_comments_check before insert on public.task_comments
  for each row execute function public.task_comments_check();

create function public.task_comments_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_task      public.tasks;
  v_mentioned uuid[];
begin
  select * into v_task from public.tasks where id = new.task_id;
  -- Only people who can see the task can be mentioned.
  select coalesce(array_agg(m.profile_id), '{}') into v_mentioned
  from public.memberships m
  where m.profile_id = any (new.mentions) and m.edition_id = v_task.edition_id
    and m.committee_id = v_task.committee_id and m.status = 'active';
  perform public.notify(v_mentioned, 'mention', 'You were mentioned', v_task.id, left(new.body, 200));
  perform public.notify(
    array(select unnest(public.task_assignee_profiles(v_task.id) || v_task.created_by
          || (select author_id from public.task_comments where id = new.parent_id))
          except select unnest(v_mentioned)),
    'comment', 'New comment', v_task.id, left(new.body, 200));
  return null;
end $$;
create trigger task_comments_notify after insert on public.task_comments
  for each row execute function public.task_comments_notify();

create function public.task_attachments_log() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_task(new.task_id, 'attachment', jsonb_build_object('kind', new.kind, 'title', coalesce(new.title, new.url, new.storage_path)));
  elsif exists (select 1 from public.tasks where id = old.task_id) then
    perform public.log_task(old.task_id, 'attachment_removed', jsonb_build_object('title', coalesce(old.title, old.url, old.storage_path)));
  end if;
  return null;
end $$;
create trigger task_attachments_log after insert or delete on public.task_attachments
  for each row execute function public.task_attachments_log();

-- Dependencies: same edition, no cycles.
create function public.task_dependencies_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select edition_id from public.tasks where id = new.task_id) is distinct from
     (select edition_id from public.tasks where id = new.depends_on_id) then
    raise exception 'Dependencies must be in the same edition.' using errcode = 'P0001';
  end if;
  if exists (
    with recursive up(id) as (
      select new.depends_on_id
      union
      select d.depends_on_id from public.task_dependencies d join up on d.task_id = up.id
    ) select 1 from up where id = new.task_id
  ) then
    raise exception 'That would create a circular dependency.' using errcode = 'P0001';
  end if;
  perform public.log_task(new.task_id, 'dependency', jsonb_build_object('on', new.depends_on_id));
  return new;
end $$;
create trigger task_dependencies_check before insert on public.task_dependencies
  for each row execute function public.task_dependencies_check();

-- ───────────────────────── Workflow functions ─────────────────────────
-- Create a task with its skills, reference links and assignees in one transaction (runs as the caller: RLS applies).
create function public.create_task(
  p_committee    uuid,
  p_title        text,
  p_team         uuid default null,
  p_category     uuid default null,
  p_description  text default null,
  p_deliverables text default null,
  p_instructions text default null,
  p_priority     public.task_priority default 'normal',
  p_start        date default null,
  p_due          timestamptz default null,
  p_skills       uuid[] default '{}',
  p_links        jsonb default '[]',   -- [{"url": "...", "title": "..."}]
  p_assignees    uuid[] default '{}',  -- membership ids
  p_primary      uuid default null
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid;
begin
  insert into public.tasks (edition_id, committee_id, team_id, category_id, title, description, deliverables,
                            instructions, priority, start_on, due_at)
  values (public.active_edition_id(), p_committee, p_team, p_category, trim(p_title), p_description, p_deliverables,
          p_instructions, p_priority, p_start, p_due)
  returning id into v_id;

  insert into public.task_skills (task_id, skill_id) select v_id, unnest(p_skills) on conflict do nothing;

  insert into public.task_attachments (task_id, kind, url, title)
  select v_id, 'link', l ->> 'url', nullif(l ->> 'title', '') from jsonb_array_elements(p_links) l;

  -- Primary first, so it takes the primary slot.
  insert into public.task_assignments (task_id, membership_id, edition_id, committee_id)
  select v_id, m, t.edition_id, t.committee_id
  from unnest(p_assignees) with ordinality a(m, n), public.tasks t
  where t.id = v_id
  order by (m = p_primary) desc nulls last, n;
  return v_id;
end $$;

-- Make one assignee the primary owner (clear then set: the unique index allows one at a time).
create function public.set_task_primary(p_task uuid, p_membership uuid) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (select 1 from public.task_assignments where task_id = p_task and membership_id = p_membership) then
    raise exception 'That person is not assigned to this task.' using errcode = 'P0001';
  end if;
  update public.task_assignments set is_primary = false where task_id = p_task and is_primary and membership_id <> p_membership;
  update public.task_assignments set is_primary = true where task_id = p_task and membership_id = p_membership;
  if not found then raise exception 'not allowed' using errcode = '42501'; end if;
end $$;

create function public.set_task_status(p_task uuid, p_status public.task_status, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task     public.tasks;
  v_assignee boolean := public.is_task_assignee(p_task);
  v_manager  boolean := public.can_manage_task(p_task);
  v_to       public.task_status := p_status;
begin
  select * into v_task from public.tasks where id = p_task for update;
  if v_task.id is null or not public.can_view_task(p_task) then
    raise exception 'Task not found.' using errcode = 'P0001';
  end if;
  if not public.task_transition_allowed(v_task.status, p_status, v_assignee, v_manager, public.can_review_task(p_task)) then
    raise exception 'You can''t move this task from % to %.', replace(v_task.status::text, '_', ' '), replace(p_status::text, '_', ' ')
      using errcode = '42501';
  end if;
  if p_status = 'assigned' and not exists (select 1 from public.task_assignments where task_id = p_task) then
    raise exception 'Assign someone first.' using errcode = 'P0001';
  end if;
  if p_status = 'blocked' and coalesce(trim(p_reason), '') = '' then
    raise exception 'Say what is blocking the task.' using errcode = 'P0001';
  end if;
  -- Reopening a cancelled task returns it to whoever was on it.
  if v_task.status = 'cancelled' and exists (select 1 from public.task_assignments where task_id = p_task) then
    v_to := 'assigned';
  end if;

  perform set_config('app.status_reason', coalesce(left(trim(p_reason), 300), ''), true);
  update public.tasks set status = v_to,
    blocked_reason = case when v_to = 'blocked' then left(trim(p_reason), 300) end
  where id = p_task;
  perform set_config('app.status_reason', '', true);

  if v_to = 'accepted' or (v_assignee and v_to = 'in_progress') then
    update public.task_assignments a set accepted_at = coalesce(a.accepted_at, now())
    from public.memberships m
    where a.task_id = p_task and m.id = a.membership_id and m.profile_id = auth.uid();
  end if;
end $$;

-- An assignee hands in work: links and/or files already attached to the task. Creates version N+1.
create function public.submit_task_work(p_task uuid, p_note text, p_links text[] default '{}', p_attachments uuid[] default '{}')
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_task    public.tasks;
  v_id      uuid;
  v_version int;
  v_links   text[] := array(select trim(l) from unnest(p_links) l where trim(l) <> '');
begin
  select * into v_task from public.tasks where id = p_task for update;
  if v_task.id is null or not public.is_task_assignee(p_task) then
    raise exception 'Only someone assigned to this task can submit work.' using errcode = '42501';
  end if;
  if v_task.status not in ('in_progress', 'revision_required') then
    raise exception 'Start the task (or open the revision) before submitting.' using errcode = 'P0001';
  end if;
  if cardinality(v_links) > 10 or exists (select 1 from unnest(v_links) l where l !~ '^https?://' or char_length(l) > 1000) then
    raise exception 'Links must start with http:// or https:// (up to 10).' using errcode = 'P0001';
  end if;
  if cardinality(v_links) = 0 and cardinality(p_attachments) = 0 then
    raise exception 'Add a link or a file to submit.' using errcode = 'P0001';
  end if;

  select coalesce(max(version), 0) + 1 into v_version from public.task_submissions where task_id = p_task;
  insert into public.task_submissions (task_id, version, note, links, submitted_by)
  values (p_task, v_version, nullif(left(trim(p_note), 2000), ''), v_links, auth.uid())
  returning id into v_id;

  update public.task_attachments set submission_id = v_id
  where id = any (p_attachments) and task_id = p_task and added_by = auth.uid() and submission_id is null;

  perform set_config('app.status_reason', 'Version ' || v_version, true);
  update public.tasks set status = 'submitted' where id = p_task;
  perform set_config('app.status_reason', '', true);
  perform public.log_task(p_task, 'submitted', jsonb_build_object('version', v_version));
  return v_id;
end $$;

-- A reviewer (manager who isn't an assignee, and didn't submit) approves or asks for a revision of the latest version.
create function public.review_task_submission(p_submission uuid, p_decision text, p_feedback text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_sub  public.task_submissions;
  v_task public.tasks;
begin
  select * into v_sub from public.task_submissions where id = p_submission;
  select * into v_task from public.tasks where id = v_sub.task_id for update;
  if v_task.id is null or not public.can_review_task(v_task.id) or v_sub.submitted_by = auth.uid() then
    raise exception 'You can''t review this submission.' using errcode = '42501';
  end if;
  if v_task.status not in ('submitted', 'under_review') then
    raise exception 'This task isn''t waiting for review.' using errcode = 'P0001';
  end if;
  if v_sub.version <> (select max(version) from public.task_submissions where task_id = v_task.id) then
    raise exception 'Only the latest version can be reviewed.' using errcode = 'P0001';
  end if;
  if p_decision not in ('approved', 'revision_required') then
    raise exception 'Unknown decision.' using errcode = 'P0001';
  end if;
  if p_decision = 'revision_required' and coalesce(trim(p_feedback), '') = '' then
    raise exception 'Say what needs to change.' using errcode = 'P0001';
  end if;

  insert into public.task_reviews (submission_id, task_id, reviewer_id, decision, feedback)
  values (p_submission, v_task.id, auth.uid(), p_decision, nullif(left(trim(p_feedback), 2000), ''));

  perform set_config('app.status_reason', 'Version ' || v_sub.version || coalesce(': ' || left(trim(p_feedback), 200), ''), true);
  update public.tasks set status = p_decision::public.task_status where id = v_task.id;
  perform set_config('app.status_reason', '', true);
  perform public.log_task(v_task.id, p_decision, jsonb_build_object('version', v_sub.version, 'feedback', p_feedback));
end $$;

-- Deadline reminders: due within 24 h, and overdue. One notification per task + deadline (dedupe key).
-- Never changes a task's status: a missed deadline is shown as overdue, not completed.
create function public.send_task_deadline_reminders() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_task  record;
  v_count int := 0;
begin
  for v_task in
    select id, title, due_at, due_at < now() as overdue from public.tasks
    where due_at is not null and due_at < now() + interval '24 hours'
      and status not in ('backlog', 'approved', 'completed', 'cancelled')
  loop
    perform public.notify(
      public.task_assignee_profiles(v_task.id) || case when v_task.overdue then public.task_reviewer_profiles(v_task.id) else '{}' end,
      case when v_task.overdue then 'overdue' else 'due_soon' end,
      case when v_task.overdue then 'Task overdue' else 'Due within 24 hours' end,
      v_task.id, v_task.title,
      (case when v_task.overdue then 'overdue:' else 'due_soon:' end) || v_task.id || ':' || v_task.due_at);
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- Open-task counts per person across the edition (aggregates only, no task details), so workload
-- indicators are right even when someone's other work is in a committee the viewer can't see.
create function public.member_workload()
returns table (profile_id uuid, active int, overdue int)
language sql stable security definer set search_path = '' as $$
  select m.profile_id, count(*)::int, (count(*) filter (where t.due_at < now()))::int
  from public.task_assignments a
  join public.tasks t on t.id = a.task_id
  join public.memberships m on m.id = a.membership_id
  where public.is_edition_member() and t.edition_id = public.active_edition_id()
    and t.status in ('assigned', 'accepted', 'in_progress', 'blocked', 'submitted', 'under_review', 'revision_required')
  group by m.profile_id
$$;
revoke execute on function public.member_workload() from public, anon;

-- ───────────────────────── Function privileges ─────────────────────────
-- Internal helpers: not callable through the API.
revoke execute on function public.notify(uuid[], text, text, uuid, text, text) from public, anon, authenticated;
revoke execute on function public.log_task(uuid, text, jsonb) from public, anon, authenticated;
revoke execute on function public.task_assignee_profiles(uuid) from public, anon, authenticated;
revoke execute on function public.task_reviewer_profiles(uuid) from public, anon, authenticated;
revoke execute on function public.send_task_deadline_reminders() from public, anon, authenticated;
-- Workflow entry points: signed-in users only (each checks permissions itself).
revoke execute on function public.create_task(uuid, text, uuid, uuid, text, text, text, public.task_priority, date, timestamptz, uuid[], jsonb, uuid[], uuid) from public, anon;
revoke execute on function public.set_task_primary(uuid, uuid) from public, anon;
revoke execute on function public.set_task_status(uuid, public.task_status, text) from public, anon;
revoke execute on function public.submit_task_work(uuid, text, text[], uuid[]) from public, anon;
revoke execute on function public.review_task_submission(uuid, text, text) from public, anon;

-- Every 15 minutes, local and hosted alike.
create extension if not exists pg_cron;
select cron.schedule('task-deadline-reminders', '*/15 * * * *', 'select public.send_task_deadline_reminders()');

-- ───────────────────────── Column privileges ─────────────────────────
-- Status & workflow timestamps only change through the functions above.
revoke insert, update on public.tasks from authenticated;
grant insert (edition_id, committee_id, team_id, category_id, title, description, deliverables, instructions,
              priority, start_on, due_at, created_by)
  on public.tasks to authenticated;
grant update (team_id, category_id, title, description, deliverables, instructions, priority, start_on, due_at)
  on public.tasks to authenticated;

revoke insert, update on public.task_assignments from authenticated;
grant insert (task_id, membership_id, edition_id, committee_id, assigned_by) on public.task_assignments to authenticated;
grant update (is_primary) on public.task_assignments to authenticated;

revoke insert, update, delete on public.task_submissions, public.task_reviews, public.task_status_history,
  public.task_activity from authenticated;
revoke insert, update on public.task_comments from authenticated;
grant insert (task_id, parent_id, author_id, body, mentions) on public.task_comments to authenticated;
grant update (body, edited_at) on public.task_comments to authenticated;
revoke update on public.task_attachments from authenticated;
revoke insert, update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- ───────────────────────── RLS ─────────────────────────
alter table public.task_categories     enable row level security;
alter table public.tasks               enable row level security;
alter table public.task_assignments    enable row level security;
alter table public.task_skills         enable row level security;
alter table public.task_dependencies   enable row level security;
alter table public.task_comments       enable row level security;
alter table public.task_submissions    enable row level security;
alter table public.task_reviews        enable row level security;
alter table public.task_attachments    enable row level security;
alter table public.task_status_history enable row level security;
alter table public.task_activity       enable row level security;
alter table public.notifications       enable row level security;
alter table public.task_settings       enable row level security;

-- Categories & workload bands: any signed-in user reads; the committee's head (or super admin) edits.
create policy "read" on public.task_categories for select to authenticated using (true);
create policy "insert" on public.task_categories for insert to authenticated with check (public.has_role_at_least(committee_id, 'head'));
create policy "update" on public.task_categories for update to authenticated
  using (public.has_role_at_least(committee_id, 'head')) with check (public.has_role_at_least(committee_id, 'head'));

create policy "read" on public.task_settings for select to authenticated using (true);
create policy "update" on public.task_settings for update to authenticated
  using (public.has_role_at_least(committee_id, 'head')) with check (public.has_role_at_least(committee_id, 'head'));

-- Tasks: committee members read; managers create/edit within their scope; heads delete.
create policy "read" on public.tasks for select to authenticated
  using (public.can_view_tasks(committee_id, edition_id));
create policy "insert" on public.tasks for insert to authenticated
  with check (public.can_manage_tasks(committee_id, team_id, edition_id) and created_by = (select auth.uid()));
create policy "update" on public.tasks for update to authenticated
  using (public.can_manage_tasks(committee_id, team_id, edition_id))
  with check (public.can_manage_tasks(committee_id, team_id, edition_id));
create policy "delete" on public.tasks for delete to authenticated
  using (public.has_role_at_least(committee_id, 'head', edition_id));

create policy "read" on public.task_assignments for select to authenticated
  using (public.can_view_tasks(committee_id, edition_id));
create policy "insert" on public.task_assignments for insert to authenticated
  with check (public.can_assign(task_id, membership_id) and assigned_by = (select auth.uid()));
create policy "update" on public.task_assignments for update to authenticated
  using (public.can_manage_task(task_id)) with check (public.can_manage_task(task_id));
create policy "delete" on public.task_assignments for delete to authenticated
  using (public.can_manage_task(task_id));

create policy "read" on public.task_skills for select to authenticated using (public.can_view_task(task_id));
create policy "insert" on public.task_skills for insert to authenticated with check (public.can_manage_task(task_id));
create policy "delete" on public.task_skills for delete to authenticated using (public.can_manage_task(task_id));

create policy "read" on public.task_dependencies for select to authenticated using (public.can_view_task(task_id));
create policy "insert" on public.task_dependencies for insert to authenticated
  with check (public.can_manage_task(task_id) and public.can_view_task(depends_on_id) and created_by = (select auth.uid()));
create policy "delete" on public.task_dependencies for delete to authenticated using (public.can_manage_task(task_id));

create policy "read" on public.task_comments for select to authenticated using (public.can_view_task(task_id));
create policy "insert" on public.task_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and public.can_participate_task(task_id));
create policy "update" on public.task_comments for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
create policy "delete" on public.task_comments for delete to authenticated
  using (author_id = (select auth.uid()) or public.can_manage_task(task_id));

create policy "read" on public.task_attachments for select to authenticated using (public.can_view_task(task_id));
create policy "insert" on public.task_attachments for insert to authenticated
  with check (added_by = (select auth.uid()) and submission_id is null and public.can_participate_task(task_id));
create policy "delete" on public.task_attachments for delete to authenticated
  using ((added_by = (select auth.uid()) and submission_id is null) or public.can_manage_task(task_id));

create policy "read" on public.task_submissions for select to authenticated using (public.can_view_task(task_id));
create policy "read" on public.task_reviews for select to authenticated using (public.can_view_task(task_id));
create policy "read" on public.task_status_history for select to authenticated using (public.can_view_task(task_id));
create policy "read" on public.task_activity for select to authenticated using (public.can_view_task(task_id));

create policy "read own" on public.notifications for select to authenticated using (profile_id = (select auth.uid()));
create policy "update own" on public.notifications for update to authenticated
  using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));
create policy "delete own" on public.notifications for delete to authenticated using (profile_id = (select auth.uid()));

-- ───────────────────────── Storage: task files ─────────────────────────
-- Private bucket, path <task id>/<file>. Read = can see the task; write = task participant.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('task-files', 'task-files', false, 10 * 1024 * 1024,
   array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']);

create function public.task_id_from_path(p_name text) returns uuid
language sql immutable set search_path = '' as $$
  select case when split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then split_part(p_name, '/', 1)::uuid end
$$;

create policy "task files read" on storage.objects for select to authenticated
  using (bucket_id = 'task-files' and public.can_view_task(public.task_id_from_path(name)));
create policy "task files insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'task-files' and public.can_participate_task(public.task_id_from_path(name)));
create policy "task files delete" on storage.objects for delete to authenticated
  using (bucket_id = 'task-files' and (owner_id = (select auth.uid())::text or public.can_manage_task(public.task_id_from_path(name))));

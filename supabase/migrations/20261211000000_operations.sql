-- Phase 6 — Operations: cross-committee support requests, the Brand Kit, and read-only analytics/activity
-- functions. Forward-only. Analytics functions are SECURITY INVOKER: they aggregate in SQL but every row
-- still passes the caller's RLS, so reports and exports can never show more than the normal pages do.

-- ═════════════════════════ Cross-committee support requests ═════════════════════════
create table public.support_requests (
  id                uuid primary key default gen_random_uuid(),
  edition_id        uuid not null,
  from_committee_id uuid not null references public.committees (id) on delete cascade,
  to_committee_id   uuid not null references public.committees (id) on delete cascade,
  title             text not null check (char_length(title) between 3 and 160),
  description       text check (char_length(description) <= 5000),
  instructions      text check (char_length(instructions) <= 2000),
  event_id          uuid,
  project_id        uuid,
  skill_id          uuid references public.skills (id) on delete set null,
  members_needed    smallint not null default 1 check (members_needed between 1 and 20),
  due_at            timestamptz,
  priority          public.task_priority not null default 'normal',
  reference_links   text[] not null default '{}' check (cardinality(reference_links) <= 10),
  status            text not null default 'draft' check (status in (
                      'draft', 'submitted', 'under_review', 'accepted', 'partially_accepted',
                      'rejected', 'in_progress', 'completed', 'cancelled')),
  decision_note     text check (char_length(decision_note) <= 1000),   -- rejection reason / what was accepted
  proposed_due_at   timestamptz,                                         -- receiving side's alternative deadline
  created_by        uuid default auth.uid() references public.profiles (id) on delete set null,
  submitted_at      timestamptz,
  decided_at        timestamptz,
  completed_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (from_committee_id <> to_committee_id),
  unique (id, edition_id, to_committee_id),
  foreign key (edition_id, from_committee_id) references public.edition_committees on delete cascade,
  foreign key (edition_id, to_committee_id) references public.edition_committees on delete cascade,
  foreign key (event_id, edition_id) references public.events (id, edition_id) on delete set null (event_id),
  foreign key (project_id, edition_id) references public.projects (id, edition_id) on delete set null (project_id)
);
create index support_requests_from on public.support_requests (edition_id, from_committee_id, status);
create index support_requests_to on public.support_requests (edition_id, to_committee_id, status);
create index support_requests_event on public.support_requests (event_id, edition_id);
create index support_requests_project on public.support_requests (project_id, edition_id);
create index support_requests_skill on public.support_requests (skill_id);
create index support_requests_created_by on public.support_requests (created_by);
create index support_requests_from_fk on public.support_requests (from_committee_id);
create index support_requests_to_fk on public.support_requests (to_committee_id);
create trigger support_requests_updated_at before update on public.support_requests
  for each row execute function public.set_updated_at();

-- Members the receiving committee puts on the request (from that committee only, by FK).
create table public.support_request_members (
  request_id     uuid not null,
  membership_id  uuid not null,
  edition_id     uuid not null,
  committee_id   uuid not null,
  assigned_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  primary key (request_id, membership_id),
  foreign key (request_id, edition_id, committee_id)
    references public.support_requests (id, edition_id, to_committee_id) on delete cascade,
  foreign key (membership_id, edition_id, committee_id)
    references public.memberships (id, edition_id, committee_id) on delete cascade
);
create index support_request_members_request on public.support_request_members (request_id, edition_id, committee_id);
create index support_request_members_membership on public.support_request_members (membership_id, edition_id, committee_id);
create index support_request_members_assigned_by on public.support_request_members (assigned_by);

-- Real tasks of the receiving committee that fulfil the request (the one task system; just a link).
create table public.support_request_tasks (
  request_id    uuid not null,
  task_id       uuid not null,
  edition_id    uuid not null,
  committee_id  uuid not null,
  linked_by     uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  primary key (request_id, task_id),
  foreign key (request_id, edition_id, committee_id)
    references public.support_requests (id, edition_id, to_committee_id) on delete cascade,
  foreign key (task_id, edition_id, committee_id)
    references public.tasks (id, edition_id, committee_id) on delete cascade
);
create index support_request_tasks_request on public.support_request_tasks (request_id, edition_id, committee_id);
create index support_request_tasks_task on public.support_request_tasks (task_id, edition_id, committee_id);
create index support_request_tasks_linked_by on public.support_request_tasks (linked_by);

create table public.support_request_comments (
  id          uuid primary key default gen_random_uuid(),
  request_id  uuid not null references public.support_requests (id) on delete cascade,
  author_id   uuid default auth.uid() references public.profiles (id) on delete set null,
  body        text not null check (char_length(trim(body)) between 1 and 2000),
  created_at  timestamptz not null default now()
);
create index support_request_comments_request on public.support_request_comments (request_id, created_at);
create index support_request_comments_author on public.support_request_comments (author_id);

-- Request history reuses the collaboration activity log.
alter table public.collab_activity add column request_id uuid references public.support_requests (id) on delete cascade;
alter table public.collab_activity drop constraint collab_activity_check;
alter table public.collab_activity add constraint collab_activity_target check (num_nonnulls(project_id, asset_id, request_id) >= 1);
create index collab_activity_request on public.collab_activity (request_id, created_at desc);

-- ── helpers ──
-- See: Super Admin, any active member of the requesting committee, and (once submitted) of the receiving one.
create function public.can_view_request(p_request uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.support_requests r where r.id = p_request and (
    public.is_super_admin()
    or public.my_role(r.from_committee_id, r.edition_id) is not null
    or (r.status <> 'draft' and public.my_role(r.to_committee_id, r.edition_id) is not null)))
$$;
-- Requesting side: Super Admin, the creator (while still in that committee), coordinators+ of that committee.
create function public.owns_request(p_request uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.support_requests r where r.id = p_request and (
    public.has_role_at_least(r.from_committee_id, 'coordinator', r.edition_id)
    or (r.created_by = auth.uid() and public.my_role(r.from_committee_id, r.edition_id) is not null)))
$$;
-- Receiving side: coordinators/heads of the requested committee (and Super Admin). Never the requesters.
create function public.handles_request(p_request uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.support_requests r where r.id = p_request and r.status <> 'draft'
                 and public.has_role_at_least(r.to_committee_id, 'coordinator', r.edition_id))
$$;
-- Staffing: only accepted work, only active members.
create function public.can_staff_request(p_request uuid, p_membership uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.handles_request(p_request)
     and exists (select 1 from public.support_requests r where r.id = p_request
                 and r.status in ('accepted', 'partially_accepted', 'in_progress'))
     and exists (select 1 from public.memberships m where m.id = p_membership and m.status = 'active')
$$;

create function public.log_request(p_request uuid, p_action text, p_details jsonb default '{}') returns void
language sql security definer set search_path = '' as $$
  insert into public.collab_activity (edition_id, request_id, actor_id, action, details)
  select r.edition_id, r.id, auth.uid(), p_action, coalesce(p_details, '{}') from public.support_requests r where r.id = p_request
$$;

-- People to tell about a request: the other side's coordinators/heads (+ the creator when it's the receiving side acting).
create function public.request_recipients(p_request uuid, p_to_requesters boolean) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select case when p_to_requesters
    then public.committee_manager_profiles(r.from_committee_id, r.edition_id) || array[r.created_by]
    else public.committee_manager_profiles(r.to_committee_id, r.edition_id) end
  from public.support_requests r where r.id = p_request
$$;

-- A linked project must be one the author can see (edits are limited to draft/submitted by the policy).
create function public.support_requests_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.project_id is not null and (tg_op = 'INSERT' or new.project_id is distinct from old.project_id)
     and not public.can_view_project(new.project_id) then
    raise exception 'You can''t link that project' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger support_requests_check before insert or update on public.support_requests
  for each row execute function public.support_requests_check();

-- The lifecycle. Requesters submit/cancel; the receiving committee reviews, decides, runs and completes.
create function public.set_request_status(
  p_request uuid, p_status text, p_note text default null, p_proposed_due timestamptz default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.support_requests;
  v_owner boolean := public.owns_request(p_request);
  v_handler boolean := public.handles_request(p_request);
  v_note text := nullif(trim(p_note), '');
  v_ok boolean;
begin
  select * into r from public.support_requests where id = p_request for update;
  if not found or not public.can_view_request(p_request) then
    raise exception 'Request not found' using errcode = '42501';
  end if;
  v_ok := case p_status
    when 'submitted' then v_owner and r.status = 'draft'
    when 'cancelled' then v_owner and r.status in ('draft', 'submitted', 'under_review', 'accepted', 'partially_accepted')
    when 'under_review' then v_handler and r.status = 'submitted'
    when 'accepted' then v_handler and r.status in ('submitted', 'under_review')
    when 'partially_accepted' then v_handler and r.status in ('submitted', 'under_review')
    when 'rejected' then v_handler and r.status in ('submitted', 'under_review')
    when 'in_progress' then v_handler and r.status in ('accepted', 'partially_accepted')
    when 'completed' then v_handler and r.status in ('accepted', 'partially_accepted', 'in_progress')
    else false end;
  if not coalesce(v_ok, false) then
    raise exception 'You can''t move this request from % to %', r.status, p_status using errcode = '42501';
  end if;
  if p_status in ('rejected', 'partially_accepted') and v_note is null then
    raise exception 'Say why: a rejection reason, or what part is covered';
  end if;
  if p_proposed_due is not null and not v_handler then
    raise exception 'Only the receiving committee proposes a deadline' using errcode = '42501';
  end if;
  if char_length(v_note) > 1000 then raise exception 'Keep the note under 1000 characters'; end if;

  update public.support_requests set
    status = p_status,
    decision_note = case when p_status in ('accepted', 'partially_accepted', 'rejected') then v_note else coalesce(v_note, decision_note) end,
    proposed_due_at = coalesce(p_proposed_due, proposed_due_at),
    submitted_at = case when p_status = 'submitted' then now() else submitted_at end,
    decided_at = case when p_status in ('accepted', 'partially_accepted', 'rejected') then now() else decided_at end,
    completed_at = case when p_status = 'completed' then now() else completed_at end
  where id = p_request;

  perform public.log_request(p_request, 'request_' || p_status,
    jsonb_strip_nulls(jsonb_build_object('from', r.status, 'note', v_note, 'proposed_due', p_proposed_due)));
  if r.status = 'draft' and p_status = 'cancelled' then return; end if;  -- the receiving side never saw the draft
  perform public.notify_collab(
    public.request_recipients(p_request, not (p_status in ('submitted', 'cancelled'))),
    'request_' || p_status,
    case p_status
      when 'submitted' then 'New support request: ' when 'cancelled' then 'Request cancelled: '
      when 'under_review' then 'Request under review: ' when 'accepted' then 'Request accepted: '
      when 'partially_accepted' then 'Request partially accepted: ' when 'rejected' then 'Request rejected: '
      when 'in_progress' then 'Request in progress: ' else 'Request completed: ' end || r.title,
    '/requests/' || p_request, v_note);
end $$;

create function public.support_request_links_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'support_request_members' then
    if tg_op = 'INSERT' then
      perform public.log_request(new.request_id, 'request_member_added', jsonb_build_object('profile', public.membership_profile(new.membership_id)));
      perform public.notify_collab(array[public.membership_profile(new.membership_id)], 'request_assigned',
        'You were put on a support request: ' || (select title from public.support_requests where id = new.request_id),
        '/requests/' || new.request_id);
    else
      perform public.log_request(old.request_id, 'request_member_removed', jsonb_build_object('profile', public.membership_profile(old.membership_id)));
    end if;
  else
    if tg_op = 'INSERT' then
      perform public.log_request(new.request_id, 'request_task_linked', jsonb_build_object('task', new.task_id));
    else
      perform public.log_request(old.request_id, 'request_task_unlinked', jsonb_build_object('task', old.task_id));
    end if;
  end if;
  return null;
end $$;
create trigger support_request_members_after after insert or delete on public.support_request_members
  for each row execute function public.support_request_links_after();
create trigger support_request_tasks_after after insert or delete on public.support_request_tasks
  for each row execute function public.support_request_links_after();

-- Fill edition/committee from the request so callers only pass ids (FKs then pin them to the receiving committee).
create function public.support_request_links_fill() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select edition_id, to_committee_id into new.edition_id, new.committee_id from public.support_requests where id = new.request_id;
  return new;
end $$;
create trigger support_request_members_fill before insert on public.support_request_members
  for each row execute function public.support_request_links_fill();
create trigger support_request_tasks_fill before insert on public.support_request_tasks
  for each row execute function public.support_request_links_fill();

create function public.support_request_comments_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r public.support_requests;
begin
  select * into r from public.support_requests where id = new.request_id;
  if r.status <> 'draft' then
    perform public.notify_collab(
      public.request_recipients(new.request_id, true) || public.request_recipients(new.request_id, false),
      'request_comment', 'New comment on request: ' || r.title, '/requests/' || r.id, new.body);
  end if;
  return null;
end $$;
create trigger support_request_comments_after after insert on public.support_request_comments
  for each row execute function public.support_request_comments_after();

-- Linked tasks as titles/status for everyone who can see the request (seeing never grants task rights).
create function public.request_task_summaries(p_request uuid)
returns table (task_id uuid, title text, status public.task_status, due_at timestamptz, can_open boolean)
language sql stable security definer set search_path = '' as $$
  select t.id, t.title, t.status, t.due_at, public.can_view_task(t.id)
  from public.support_request_tasks rt join public.tasks t on t.id = rt.task_id
  where rt.request_id = p_request and public.can_view_request(p_request)
  order by t.due_at nulls last
$$;

-- Request attachments: private bucket, path <request id>/<file>, ≤ 10 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('requests', 'requests', false, 10 * 1024 * 1024,
   array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf', 'application/zip', 'text/plain']);
create policy "request files read" on storage.objects for select to authenticated using (
  bucket_id = 'requests' and public.can_view_request(public.uuid_segment(name, 1)));
create policy "request files insert" on storage.objects for insert to authenticated with check (
  bucket_id = 'requests' and (public.owns_request(public.uuid_segment(name, 1)) or public.handles_request(public.uuid_segment(name, 1))));
create policy "request files delete" on storage.objects for delete to authenticated using (
  bucket_id = 'requests' and (public.owns_request(public.uuid_segment(name, 1)) or public.is_super_admin()));

-- ═════════════════════════ Brand Kit ═════════════════════════
-- Official resources only: nothing is pre-filled. Super Admin and the Digital committee's head curate;
-- every edition member reads what is published.
create table public.brand_resources (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null check (kind in ('logo', 'logo_variant', 'colour', 'typography', 'font', 'poster_template',
                                              'social_template', 'guideline', 'background', 'reference')),
  title         text not null check (char_length(title) between 1 and 120),
  body          text check (char_length(body) <= 5000),
  value         text check (char_length(value) <= 200),
  url           text check (url ~ '^https?://' and char_length(url) <= 1000),
  storage_path  text check (storage_path like id::text || '/%'),
  file_name     text check (char_length(file_name) <= 200),
  mime_type     text check (char_length(mime_type) <= 100),
  status        text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  version       int not null default 1,
  sort_order    int not null default 0,
  published_at  timestamptz,
  created_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (kind <> 'colour' or value ~ '^#[0-9A-Fa-f]{6}$')
);
create index brand_resources_kind on public.brand_resources (kind, status, sort_order);
create index brand_resources_created_by on public.brand_resources (created_by);
create index brand_resources_updated_by on public.brand_resources (updated_by);
create trigger brand_resources_updated_at before update on public.brand_resources
  for each row execute function public.set_updated_at();

create function public.can_manage_brand() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_super_admin() or exists (
    select 1 from public.memberships m join public.committees c on c.id = m.committee_id
    where m.profile_id = auth.uid() and m.edition_id = public.active_edition_id() and m.status = 'active'
      and m.role = 'head' and c.slug = 'digital')
$$;

create function public.brand_resources_before() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.updated_by := auth.uid();
  if tg_op = 'UPDATE' then
    -- A new version when the content changes or a file is replaced (attaching the first file isn't a revision).
    if (new.body, new.value, new.url) is distinct from (old.body, old.value, old.url)
       or (old.storage_path is not null and new.storage_path is distinct from old.storage_path) then
      new.version := old.version + 1;
    else
      new.version := old.version;
    end if;
  end if;
  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published' or new.version <> old.version) then
    new.published_at := now();
  end if;
  return new;
end $$;
create trigger brand_resources_before before insert or update on public.brand_resources
  for each row execute function public.brand_resources_before();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('brand', 'brand', false, 25 * 1024 * 1024,
   array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'application/pdf', 'application/zip',
         'font/ttf', 'font/otf', 'font/woff', 'font/woff2', 'application/octet-stream']);
create policy "brand files read" on storage.objects for select to authenticated using (
  bucket_id = 'brand' and exists (select 1 from public.brand_resources b where b.id = public.uuid_segment(name, 1)
    and (public.can_manage_brand() or (b.status = 'published' and public.is_edition_member()))));
create policy "brand files insert" on storage.objects for insert to authenticated with check (
  bucket_id = 'brand' and public.can_manage_brand() and exists (select 1 from public.brand_resources b where b.id = public.uuid_segment(name, 1)));
create policy "brand files delete" on storage.objects for delete to authenticated using (
  bucket_id = 'brand' and public.can_manage_brand());

-- ═════════════════════════ Analytics (SECURITY INVOKER: RLS applies) ═════════════════════════
-- Dates filter on the task's deadline, or its creation when it has none.
create function public.analytics_tasks(
  p_edition uuid, p_from timestamptz default null, p_to timestamptz default null, p_committee uuid default null,
  p_team uuid default null, p_event uuid default null, p_project uuid default null
) returns table (committee_id uuid, status public.task_status, total int, overdue int, on_time int, late int, revisions int)
language sql stable security invoker set search_path = '' as $$
  select t.committee_id, t.status, count(*)::int,
    count(*) filter (where t.due_at < now() and t.status in ('assigned', 'accepted', 'in_progress', 'blocked', 'submitted', 'under_review', 'revision_required'))::int,
    count(*) filter (where t.status in ('approved', 'completed') and t.due_at is not null and coalesce(t.completed_at, t.updated_at) <= t.due_at)::int,
    count(*) filter (where t.status in ('approved', 'completed') and t.due_at is not null and coalesce(t.completed_at, t.updated_at) > t.due_at)::int,
    coalesce(sum((select count(*) from public.task_reviews rv where rv.task_id = t.id and rv.decision = 'revision_required')), 0)::int
  from public.tasks t
  where t.edition_id = p_edition
    and (p_committee is null or t.committee_id = p_committee)
    and (p_team is null or t.team_id = p_team)
    and (p_event is null or t.event_id = p_event)
    and (p_project is null or exists (select 1 from public.project_tasks pt where pt.task_id = t.id and pt.project_id = p_project))
    and (p_from is null or coalesce(t.due_at, t.created_at) >= p_from)
    and (p_to is null or coalesce(t.due_at, t.created_at) < p_to)
  group by t.committee_id, t.status
$$;

-- Per member: what they're carrying and what they've delivered. Counts, never a score.
create function public.analytics_members(
  p_edition uuid, p_from timestamptz default null, p_to timestamptz default null, p_committee uuid default null, p_team uuid default null
) returns table (membership_id uuid, profile_id uuid, committee_id uuid, assigned int, active int, completed int,
                 duties int, duties_done int, deliverables int, uploads int)
language sql stable security invoker set search_path = '' as $$
  select m.id, m.profile_id, m.committee_id,
    (select count(*) from public.task_assignments a join public.tasks t on t.id = a.task_id
      where a.membership_id = m.id and t.status <> 'cancelled'
        and (p_from is null or coalesce(t.due_at, t.created_at) >= p_from) and (p_to is null or coalesce(t.due_at, t.created_at) < p_to))::int,
    (select count(*) from public.task_assignments a join public.tasks t on t.id = a.task_id
      where a.membership_id = m.id and t.status in ('assigned', 'accepted', 'in_progress', 'blocked', 'submitted', 'under_review', 'revision_required'))::int,
    (select count(*) from public.task_assignments a join public.tasks t on t.id = a.task_id
      where a.membership_id = m.id and t.status in ('approved', 'completed')
        and (p_from is null or coalesce(t.completed_at, t.updated_at) >= p_from) and (p_to is null or coalesce(t.completed_at, t.updated_at) < p_to))::int,
    (select count(*) from public.event_assignments d where d.membership_id = m.id and d.status <> 'cancelled'
        and (p_from is null or d.starts_at >= p_from) and (p_to is null or d.starts_at < p_to))::int,
    (select count(*) from public.event_assignments d where d.membership_id = m.id and d.status = 'completed'
        and (p_from is null or d.starts_at >= p_from) and (p_to is null or d.starts_at < p_to))::int,
    (select count(*) from public.event_deliverables v where v.membership_id = m.id)::int,
    (select count(*) from public.assets s where s.created_by = m.profile_id and s.edition_id = p_edition and s.committee_id = m.committee_id
        and (p_from is null or s.created_at >= p_from) and (p_to is null or s.created_at < p_to))::int
  from public.memberships m
  where m.edition_id = p_edition and m.status = 'active'
    and (p_committee is null or m.committee_id = p_committee)
    and (p_team is null or exists (select 1 from public.team_members tm where tm.membership_id = m.id and tm.team_id = p_team))
$$;

-- Skill utilisation: members who list a skill vs. tasks that need it vs. distinct members assigned to those tasks.
create function public.analytics_skills(p_edition uuid, p_committee uuid default null)
returns table (skill_id uuid, members int, tasks int, members_used int)
language sql stable security invoker set search_path = '' as $$
  with need as (
    select ts.skill_id, t.id as task_id from public.task_skills ts join public.tasks t on t.id = ts.task_id
    where t.edition_id = p_edition and t.status <> 'cancelled' and (p_committee is null or t.committee_id = p_committee)),
  have as (
    select ms.skill_id, ms.profile_id from public.member_skills ms
    where exists (select 1 from public.memberships m where m.profile_id = ms.profile_id and m.edition_id = p_edition and m.status = 'active'
                  and (p_committee is null or m.committee_id = p_committee)))
  select s.id,
    (select count(*) from have h where h.skill_id = s.id)::int,
    (select count(*) from need n where n.skill_id = s.id)::int,
    (select count(distinct a.membership_id) from need n join public.task_assignments a on a.task_id = n.task_id where n.skill_id = s.id)::int
  from public.skills s
  where exists (select 1 from have h where h.skill_id = s.id) or exists (select 1 from need n where n.skill_id = s.id)
$$;

-- Per event and committee: coverage positions (capped like the planner), duties and deliverables.
create function public.analytics_events(
  p_edition uuid, p_from timestamptz default null, p_to timestamptz default null, p_committee uuid default null, p_event uuid default null
) returns table (event_id uuid, committee_id uuid, required int, filled int, mandatory_required int, mandatory_filled int,
                 duties int, deliverables int, deliverables_done int)
language sql stable security invoker set search_path = '' as $$
  with ec as (
    select ec.event_id, ec.committee_id from public.event_committees ec join public.events e on e.id = ec.event_id
    where ec.edition_id = p_edition and e.status <> 'cancelled'
      and (p_committee is null or ec.committee_id = p_committee) and (p_event is null or ec.event_id = p_event)
      and (p_from is null or e.ends_at >= p_from) and (p_to is null or e.starts_at < p_to)),
  req as (
    select r.event_id, r.committee_id, r.required_count, r.mandatory,
      least(r.required_count, (select count(*) from public.event_assignments d where d.requirement_id = r.id
                               and d.status not in ('cancelled'))) as filled
    from public.event_requirements r join ec using (event_id, committee_id))
  select ec.event_id, ec.committee_id,
    coalesce((select sum(required_count) from req where req.event_id = ec.event_id and req.committee_id = ec.committee_id), 0)::int,
    coalesce((select sum(filled) from req where req.event_id = ec.event_id and req.committee_id = ec.committee_id), 0)::int,
    coalesce((select sum(required_count) from req where req.event_id = ec.event_id and req.committee_id = ec.committee_id and mandatory), 0)::int,
    coalesce((select sum(filled) from req where req.event_id = ec.event_id and req.committee_id = ec.committee_id and mandatory), 0)::int,
    (select count(*) from public.event_assignments d where d.event_id = ec.event_id and d.committee_id = ec.committee_id and d.status <> 'cancelled')::int,
    (select count(*) from public.event_deliverables v where v.event_id = ec.event_id and v.committee_id = ec.committee_id)::int,
    (select count(*) from public.event_deliverables v left join public.tasks t on t.id = v.task_id
      where v.event_id = ec.event_id and v.committee_id = ec.committee_id
        and (t.status in ('approved', 'completed') or (v.task_id is null and v.output_url is not null)))::int
  from ec
$$;

-- Projects and assets by committee / status / category.
create function public.analytics_collab(p_edition uuid, p_from timestamptz default null, p_to timestamptz default null, p_committee uuid default null)
returns table (kind text, committee_id uuid, status text, category text, n int)
language sql stable security invoker set search_path = '' as $$
  select 'project', p.committee_id, p.status, null::text, count(*)::int from public.projects p
  where p.edition_id = p_edition and (p_committee is null or p.committee_id = p_committee)
    and (p_from is null or p.created_at >= p_from) and (p_to is null or p.created_at < p_to)
  group by p.committee_id, p.status
  union all
  select 'asset', a.committee_id, a.status, coalesce(c.group_name || ' · ' || c.name, 'Uncategorised'), count(*)::int
  from public.assets a left join public.asset_categories c on c.id = a.category_id
  where a.edition_id = p_edition and (p_committee is null or a.committee_id = p_committee)
    and (p_from is null or a.created_at >= p_from) and (p_to is null or a.created_at < p_to)
  group by a.committee_id, a.status, c.group_name, c.name
$$;

-- One feed over the existing logs (task activity + status history, event activity, project/asset/request
-- activity). Nothing is copied; each source's own read policy decides what the caller sees.
create function public.activity_feed(
  p_edition uuid, p_before timestamptz default null, p_limit int default 50, p_committee uuid default null, p_kind text default null
) returns table (kind text, at timestamptz, actor_id uuid, action text, details jsonb, committee_id uuid,
                 label text, task_id uuid, event_id uuid, project_id uuid, asset_id uuid, request_id uuid)
language sql stable security invoker set search_path = '' as $$
  select * from (
    select 'task'::text, a.created_at, a.actor_id, a.action, a.details, t.committee_id, t.title, t.id, t.event_id, null::uuid, null::uuid, null::uuid
    from public.task_activity a join public.tasks t on t.id = a.task_id
    where t.edition_id = p_edition and (p_kind is null or p_kind = 'task')
    union all
    select 'task', h.changed_at, h.changed_by, 'status:' || h.to_status, jsonb_strip_nulls(jsonb_build_object('from', h.from_status, 'reason', h.reason)),
           t.committee_id, t.title, t.id, t.event_id, null, null, null
    from public.task_status_history h join public.tasks t on t.id = h.task_id
    where t.edition_id = p_edition and (p_kind is null or p_kind = 'task')
    union all
    select 'event', a.created_at, a.actor_id, a.action, a.details, a.committee_id, e.name, null, e.id, null, null, null
    from public.event_activity a join public.events e on e.id = a.event_id
    where e.edition_id = p_edition and (p_kind is null or p_kind = 'event')
    union all
    select case when a.request_id is not null then 'request' when a.asset_id is not null then 'asset' else 'project' end,
           a.created_at, a.actor_id, a.action, a.details,
           coalesce(r.to_committee_id, s.committee_id, p.committee_id), coalesce(r.title, s.name, p.name),
           null, r.event_id, coalesce(a.project_id, r.project_id), a.asset_id, a.request_id
    from public.collab_activity a
      left join public.support_requests r on r.id = a.request_id
      left join public.assets s on s.id = a.asset_id
      left join public.projects p on p.id = a.project_id
    where a.edition_id = p_edition
      and (p_kind is null or p_kind = case when a.request_id is not null then 'request' when a.asset_id is not null then 'asset' else 'project' end)
  ) f (kind, at, actor_id, action, details, committee_id, label, task_id, event_id, project_id, asset_id, request_id)
  where (p_before is null or f.at < p_before)
    and (p_committee is null or f.committee_id = p_committee or (f.kind = 'request' and exists (
          select 1 from public.support_requests r2 where r2.id = f.request_id and r2.from_committee_id = p_committee)))
  order by f.at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 500)
$$;

-- ═════════════════════════ Grants ═════════════════════════
revoke execute on function public.log_request(uuid, text, jsonb) from public, anon, authenticated;
revoke execute on function public.request_recipients(uuid, boolean) from public, anon, authenticated;
revoke execute on function public.support_requests_check() from public, anon, authenticated;
revoke execute on function public.support_request_links_after() from public, anon, authenticated;
revoke execute on function public.support_request_links_fill() from public, anon, authenticated;
revoke execute on function public.support_request_comments_after() from public, anon, authenticated;
revoke execute on function public.brand_resources_before() from public, anon, authenticated;
revoke execute on function public.can_view_request(uuid) from public, anon;
revoke execute on function public.owns_request(uuid) from public, anon;
revoke execute on function public.handles_request(uuid) from public, anon;
revoke execute on function public.can_staff_request(uuid, uuid) from public, anon;
revoke execute on function public.set_request_status(uuid, text, text, timestamptz) from public, anon;
revoke execute on function public.request_task_summaries(uuid) from public, anon;
revoke execute on function public.can_manage_brand() from public, anon;
revoke execute on function public.analytics_tasks(uuid, timestamptz, timestamptz, uuid, uuid, uuid, uuid) from public, anon;
revoke execute on function public.analytics_members(uuid, timestamptz, timestamptz, uuid, uuid) from public, anon;
revoke execute on function public.analytics_skills(uuid, uuid) from public, anon;
revoke execute on function public.analytics_events(uuid, timestamptz, timestamptz, uuid, uuid) from public, anon;
revoke execute on function public.analytics_collab(uuid, timestamptz, timestamptz, uuid) from public, anon;
revoke execute on function public.activity_feed(uuid, timestamptz, int, uuid, text) from public, anon;

-- Status and audit fields only move through set_request_status(); triggers fill the rest.
revoke insert, update on public.support_requests from authenticated;
grant insert (edition_id, from_committee_id, to_committee_id, title, description, instructions, event_id, project_id, skill_id,
              members_needed, due_at, priority, reference_links),
      update (title, description, instructions, event_id, project_id, skill_id, members_needed, due_at, priority, reference_links)
  on public.support_requests to authenticated;
revoke insert, update on public.support_request_members from authenticated;
grant insert (request_id, membership_id) on public.support_request_members to authenticated;
revoke insert, update on public.support_request_tasks from authenticated;
grant insert (request_id, task_id) on public.support_request_tasks to authenticated;
revoke insert, update on public.support_request_comments from authenticated;
grant insert (request_id, body) on public.support_request_comments to authenticated;
revoke insert, update on public.brand_resources from authenticated;
grant insert (kind, title, body, value, url, storage_path, file_name, mime_type, status, sort_order),
      update (title, body, value, url, storage_path, file_name, mime_type, status, sort_order)
  on public.brand_resources to authenticated;

-- ═════════════════════════ RLS ═════════════════════════
alter table public.support_requests enable row level security;
alter table public.support_request_members enable row level security;
alter table public.support_request_tasks enable row level security;
alter table public.support_request_comments enable row level security;
alter table public.brand_resources enable row level security;

create policy "read" on public.support_requests for select to authenticated using (public.can_view_request(id));
-- Team leaders+ of the requesting committee raise requests (always as drafts).
create policy "create" on public.support_requests for insert to authenticated with check (
  created_by = (select auth.uid()) and public.has_role_at_least(from_committee_id, 'team_leader', edition_id));
create policy "edit" on public.support_requests for update to authenticated
  using (public.owns_request(id) and status in ('draft', 'submitted'))
  with check (public.owns_request(id) and status in ('draft', 'submitted'));
create policy "delete draft" on public.support_requests for delete to authenticated
  using (status = 'draft' and public.owns_request(id));

create policy "read" on public.support_request_members for select to authenticated using (public.can_view_request(request_id));
create policy "assign" on public.support_request_members for insert to authenticated
  with check (public.can_staff_request(request_id, membership_id));
create policy "unassign" on public.support_request_members for delete to authenticated using (public.handles_request(request_id));

-- Linking a task needs the request role AND the normal right to manage that task.
create policy "read" on public.support_request_tasks for select to authenticated using (public.can_view_request(request_id));
create policy "link" on public.support_request_tasks for insert to authenticated
  with check (public.handles_request(request_id) and public.can_manage_task(task_id));
create policy "unlink" on public.support_request_tasks for delete to authenticated using (public.handles_request(request_id));

create policy "read" on public.support_request_comments for select to authenticated using (public.can_view_request(request_id));
create policy "comment" on public.support_request_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and public.can_view_request(request_id));
create policy "delete own" on public.support_request_comments for delete to authenticated
  using (author_id = (select auth.uid()));

create policy "read" on public.brand_resources for select to authenticated
  using (public.can_manage_brand() or (status = 'published' and public.is_edition_member()));
create policy "insert" on public.brand_resources for insert to authenticated with check (public.can_manage_brand());
create policy "update" on public.brand_resources for update to authenticated
  using (public.can_manage_brand()) with check (public.can_manage_brand());
create policy "delete" on public.brand_resources for delete to authenticated
  using (public.is_super_admin() and status = 'archived');

-- collab_activity: requests join projects and assets.
drop policy "read" on public.collab_activity;
create policy "read" on public.collab_activity for select to authenticated using (
  case when request_id is not null then public.can_view_request(request_id)
       when project_id is not null then public.can_view_project(project_id)
       else public.can_view_asset(asset_id) end);

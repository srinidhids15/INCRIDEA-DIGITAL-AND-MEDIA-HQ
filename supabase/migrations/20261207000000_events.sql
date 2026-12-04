-- Phase 3: Events & coverage planning. Forward-only; builds on core + people + tasks.
-- Adds: event categories, coverage roles, deliverable types, events (multi-session), participating
-- committees, coverage requirements, duties (coverage/shift assignments) with conflict checks,
-- the social-media content schedule, deliverables, equipment plans, duty change requests,
-- event activity (audit trail), event notifications + reminders, event cover storage, and their RLS.
--
-- Rules of the road:
--  * Work itself (deadlines, submissions, reviews, approvals) stays in tasks. Content items and
--    deliverables only point at a task; their approval state is read from that task.
--  * Every committee's coverage rows hang off event_committees (event, committee, edition), so a
--    committee can only plan an event it takes part in, in the same edition.
--  * Overlapping duties for one person are refused unless a coordinator+ records an override reason.
--  * Members never edit duties: they confirm or raise a change request through functions.

-- ───────────────────────── Types & config tables ─────────────────────────
create type public.event_status as enum ('draft', 'planning', 'scheduled', 'ongoing', 'completed', 'cancelled');

create table public.event_categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (char_length(name) between 1 and 60),
  sort_order  int not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

-- Coverage roles a committee staffs at events ("Main photographer", "Live Instagram stories"…),
-- grouped by area. The optional skill drives member recommendations.
create table public.coverage_roles (
  id            uuid primary key default gen_random_uuid(),
  committee_id  uuid not null references public.committees (id) on delete cascade,
  area          text not null check (char_length(area) between 1 and 40),
  name          text not null check (char_length(name) between 1 and 80),
  skill_id      uuid references public.skills (id) on delete set null,
  sort_order    int not null default 0,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  unique (committee_id, name),
  unique (id, committee_id)
);
create index coverage_roles_skill on public.coverage_roles (skill_id);

-- Kinds of event output a committee delivers ("Highlight reel", "Winner poster"…).
create table public.deliverable_types (
  id            uuid primary key default gen_random_uuid(),
  committee_id  uuid not null references public.committees (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 80),
  sort_order    int not null default 0,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  unique (committee_id, name),
  unique (id, committee_id)
);

-- ───────────────────────── Events ─────────────────────────
create table public.events (
  id                      uuid primary key default gen_random_uuid(),
  edition_id              uuid not null references public.editions (id) on delete cascade,
  code                    text not null check (code ~ '^[A-Z0-9][A-Z0-9-]{1,19}$'),
  name                    text not null check (char_length(name) between 3 and 160),
  description             text check (char_length(description) <= 5000),
  category_id             uuid references public.event_categories (id) on delete set null,
  cover_path              text check (cover_path like id::text || '/%'),
  venue                   text check (char_length(venue) <= 160),
  venue_details           text check (char_length(venue_details) <= 1000),
  coordinator_name        text check (char_length(coordinator_name) <= 120),
  coordinator_profile_id  uuid references public.profiles (id) on delete set null,
  requirements            text check (char_length(requirements) <= 3000),
  instructions            text check (char_length(instructions) <= 3000),
  reference_links         jsonb not null default '[]'::jsonb check (jsonb_typeof(reference_links) = 'array'),
  status                  public.event_status not null default 'draft',
  -- Span of the sessions, maintained by trigger (handy for lists, calendars and reminders).
  starts_at               timestamptz,
  ends_at                 timestamptz,
  confirmation_required   boolean not null default true,
  cancelled_reason        text check (char_length(cancelled_reason) <= 300),
  created_by              uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  unique (edition_id, code),
  unique (id, edition_id)
);
create index events_edition_time on public.events (edition_id, starts_at);
create index events_category on public.events (category_id);
create index events_created_by on public.events (created_by);
create index events_coordinator on public.events (coordinator_profile_id);
create trigger events_updated_at before update on public.events
  for each row execute function public.set_updated_at();

-- An event runs as one or more sessions (multi-day events, prelims/finals…). Times are UTC; shown in IST.
create table public.event_sessions (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references public.events (id) on delete cascade,
  title       text check (char_length(title) <= 120),
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  venue       text check (char_length(venue) <= 160),   -- null = the event's venue
  created_at  timestamptz not null default now(),
  check (ends_at > starts_at and ends_at - starts_at <= interval '24 hours'),
  unique (id, event_id)
);
create index event_sessions_event on public.event_sessions (event_id, starts_at);

create table public.event_committees (
  event_id          uuid not null,
  committee_id      uuid not null references public.committees (id),
  edition_id        uuid not null,
  responsibilities  text check (char_length(responsibilities) <= 2000),
  added_at          timestamptz not null default now(),
  primary key (event_id, committee_id),
  unique (event_id, committee_id, edition_id),
  foreign key (event_id, edition_id) references public.events (id, edition_id) on delete cascade,
  foreign key (edition_id, committee_id) references public.edition_committees on delete cascade
);
create index event_committees_committee on public.event_committees (edition_id, committee_id);

-- ───────────────────────── Coverage requirements & duties ─────────────────────────
create table public.event_requirements (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null,
  committee_id    uuid not null,
  edition_id      uuid not null,
  role_id         uuid not null,
  session_id      uuid,                      -- null = the whole event
  required_count  smallint not null check (required_count between 1 and 50),
  mandatory       boolean not null default true,
  notes           text check (char_length(notes) <= 500),
  created_at      timestamptz not null default now(),
  unique (id, event_id, committee_id),
  unique nulls not distinct (event_id, role_id, session_id),
  foreign key (event_id, committee_id, edition_id)
    references public.event_committees (event_id, committee_id, edition_id) on delete restrict,
  foreign key (role_id, committee_id) references public.coverage_roles (id, committee_id),
  foreign key (session_id, event_id) references public.event_sessions (id, event_id) on delete cascade
);
create index event_requirements_scope on public.event_requirements (event_id, committee_id);
create index event_requirements_role on public.event_requirements (role_id, committee_id);
create index event_requirements_session on public.event_requirements (session_id, event_id);
create index event_requirements_committee on public.event_requirements (event_id, committee_id, edition_id);

-- A duty: one member, one responsibility, one time window. Covers photography/videography/post,
-- social-media responsibilities, designers and plain shifts alike.
create table public.event_assignments (
  id               uuid primary key default gen_random_uuid(),
  event_id         uuid not null,
  committee_id     uuid not null,
  edition_id       uuid not null,
  membership_id    uuid not null,
  team_id          uuid,
  role_id          uuid,
  requirement_id   uuid,
  session_id       uuid,
  responsibility   text not null check (char_length(responsibility) between 1 and 200),
  reporting_at     timestamptz,
  starts_at        timestamptz not null,
  ends_at          timestamptz not null,
  location         text check (char_length(location) <= 160),
  instructions     text check (char_length(instructions) <= 2000),
  equipment_notes  text check (char_length(equipment_notes) <= 500),
  status           text not null default 'assigned'
                     check (status in ('assigned', 'confirmed', 'change_requested', 'cancelled', 'completed')),
  override_reason  text check (char_length(override_reason) between 3 and 300),
  cancelled_reason text check (char_length(cancelled_reason) <= 300),
  assigned_by      uuid default auth.uid() references public.profiles (id) on delete set null,
  confirmed_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (ends_at > starts_at and ends_at - starts_at <= interval '24 hours'),
  check (reporting_at is null or (reporting_at <= starts_at and starts_at - reporting_at <= interval '6 hours')),
  unique (id, event_id),
  foreign key (event_id, committee_id, edition_id)
    references public.event_committees (event_id, committee_id, edition_id) on delete restrict,
  foreign key (membership_id, edition_id, committee_id)
    references public.memberships (id, edition_id, committee_id) on delete cascade,
  foreign key (team_id, edition_id, committee_id)
    references public.teams (id, edition_id, committee_id) on delete set null (team_id),
  foreign key (role_id, committee_id) references public.coverage_roles (id, committee_id),
  foreign key (requirement_id, event_id, committee_id)
    references public.event_requirements (id, event_id, committee_id) on delete set null (requirement_id),
  foreign key (session_id, event_id) references public.event_sessions (id, event_id) on delete set null (session_id)
);
create index event_assignments_event on public.event_assignments (event_id, committee_id, edition_id);
create index event_assignments_membership on public.event_assignments (membership_id, starts_at);
create index event_assignments_time on public.event_assignments (edition_id, starts_at) where status <> 'cancelled';
create index event_assignments_team on public.event_assignments (team_id, edition_id, committee_id);
create index event_assignments_role on public.event_assignments (role_id, committee_id);
create index event_assignments_requirement on public.event_assignments (requirement_id, event_id, committee_id);
create index event_assignments_session on public.event_assignments (session_id, event_id);
create index event_assignments_assigned_by on public.event_assignments (assigned_by);
create index event_assignments_member_scope on public.event_assignments (membership_id, edition_id, committee_id);
create trigger event_assignments_updated_at before update on public.event_assignments
  for each row execute function public.set_updated_at();

-- A member asks for a duty to change (clash, can't attend…). Heads/coordinators resolve it.
create table public.event_assignment_requests (
  id               uuid primary key default gen_random_uuid(),
  assignment_id    uuid not null references public.event_assignments (id) on delete cascade,
  kind             text not null check (kind in ('change', 'conflict', 'cannot_attend')),
  message          text not null check (char_length(message) between 3 and 1000),
  status           text not null default 'open' check (status in ('open', 'approved', 'declined')),
  requested_by     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  resolved_by      uuid references public.profiles (id) on delete set null,
  resolved_at      timestamptz,
  resolution_note  text check (char_length(resolution_note) <= 500),
  created_at       timestamptz not null default now()
);
create unique index event_assignment_requests_one_open on public.event_assignment_requests (assignment_id) where status = 'open';
create index event_assignment_requests_requested_by on public.event_assignment_requests (requested_by);
create index event_assignment_requests_resolved_by on public.event_assignment_requests (resolved_by);

-- ───────────────────────── Content schedule, deliverables, equipment ─────────────────────────
-- Social media plan per event: what goes out when, by whom. Approval lives on the linked task.
create table public.event_content_items (
  id             uuid primary key default gen_random_uuid(),
  event_id       uuid not null,
  committee_id   uuid not null,
  edition_id     uuid not null,
  phase          text not null check (phase in ('before', 'start', 'during', 'main', 'after', 'final')),
  title          text not null check (char_length(title) between 2 and 160),
  membership_id  uuid,
  planned_at     timestamptz,
  status         text not null default 'planned' check (status in ('planned', 'in_progress', 'ready', 'published', 'skipped')),
  reference_url  text check (reference_url ~ '^https?://' and char_length(reference_url) <= 1000),
  task_id        uuid,
  notes          text check (char_length(notes) <= 1000),
  created_by     uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  foreign key (event_id, committee_id, edition_id)
    references public.event_committees (event_id, committee_id, edition_id) on delete restrict,
  foreign key (membership_id, edition_id, committee_id)
    references public.memberships (id, edition_id, committee_id) on delete set null (membership_id),
  foreign key (task_id, edition_id, committee_id)
    references public.tasks (id, edition_id, committee_id) on delete set null (task_id)
);
create index event_content_items_event on public.event_content_items (event_id, committee_id, edition_id);
create index event_content_items_member on public.event_content_items (membership_id, edition_id, committee_id);
create index event_content_items_task on public.event_content_items (task_id, edition_id, committee_id);
create index event_content_items_created_by on public.event_content_items (created_by);
create trigger event_content_items_updated_at before update on public.event_content_items
  for each row execute function public.set_updated_at();

-- What an event must produce (raw photos, highlight reel, winner posters…). Digital creative
-- requirements are deliverables with a format and size. Submission/approval come from the task.
create table public.event_deliverables (
  id               uuid primary key default gen_random_uuid(),
  event_id         uuid not null,
  committee_id     uuid not null,
  edition_id       uuid not null,
  type_id          uuid,
  name             text not null check (char_length(name) between 2 and 160),
  membership_id    uuid,
  task_id          uuid,
  due_at           timestamptz,
  format           text check (char_length(format) <= 80),
  dimensions       text check (char_length(dimensions) <= 80),
  brief            text check (char_length(brief) <= 2000),
  reference_links  text[] not null default '{}' check (cardinality(reference_links) <= 10),
  output_url       text check (output_url ~ '^https?://' and char_length(output_url) <= 1000),
  created_by       uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  foreign key (event_id, committee_id, edition_id)
    references public.event_committees (event_id, committee_id, edition_id) on delete restrict,
  foreign key (type_id, committee_id) references public.deliverable_types (id, committee_id),
  foreign key (membership_id, edition_id, committee_id)
    references public.memberships (id, edition_id, committee_id) on delete set null (membership_id),
  foreign key (task_id, edition_id, committee_id)
    references public.tasks (id, edition_id, committee_id) on delete set null (task_id)
);
create index event_deliverables_event on public.event_deliverables (event_id, committee_id, edition_id);
create index event_deliverables_type on public.event_deliverables (type_id, committee_id);
create index event_deliverables_member on public.event_deliverables (membership_id, edition_id, committee_id);
create index event_deliverables_task on public.event_deliverables (task_id, edition_id, committee_id);
create index event_deliverables_due on public.event_deliverables (due_at) where task_id is null;
create index event_deliverables_created_by on public.event_deliverables (created_by);
create trigger event_deliverables_updated_at before update on public.event_deliverables
  for each row execute function public.set_updated_at();

-- Equipment plan. A member's declared gear is a source, never assumed available: it starts 'requested'
-- and someone confirms it.
create table public.event_equipment (
  id                         uuid primary key default gen_random_uuid(),
  event_id                   uuid not null,
  committee_id               uuid not null,
  edition_id                 uuid not null,
  assignment_id              uuid,
  item                       text not null check (char_length(item) between 1 and 120),
  category                   text not null check (category in (
                               'dslr', 'mirrorless', 'video_camera', 'lens', 'gimbal', 'tripod',
                               'microphone', 'lighting', 'drone', 'laptop', 'other')),
  quantity                   smallint not null default 1 check (quantity between 1 and 50),
  source                     text not null default 'member' check (source in ('member', 'college', 'rental', 'other')),
  member_equipment_id        uuid references public.member_equipment (id) on delete set null,
  provider                   text check (char_length(provider) <= 120),
  responsible_membership_id  uuid,
  reserved_from              timestamptz,
  return_by                  timestamptz,
  status                     text not null default 'requested' check (status in ('requested', 'confirmed', 'unavailable', 'returned')),
  notes                      text check (char_length(notes) <= 500),
  created_by                 uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now(),
  check (return_by is null or reserved_from is null or return_by > reserved_from),
  check (member_equipment_id is null or source = 'member'),
  foreign key (event_id, committee_id, edition_id)
    references public.event_committees (event_id, committee_id, edition_id) on delete restrict,
  foreign key (assignment_id, event_id) references public.event_assignments (id, event_id) on delete set null (assignment_id),
  foreign key (responsible_membership_id, edition_id, committee_id)
    references public.memberships (id, edition_id, committee_id) on delete set null (responsible_membership_id)
);
create index event_equipment_event on public.event_equipment (event_id, committee_id, edition_id);
create index event_equipment_assignment on public.event_equipment (assignment_id, event_id);
create index event_equipment_member_item on public.event_equipment (member_equipment_id);
create index event_equipment_responsible on public.event_equipment (responsible_membership_id, edition_id, committee_id);
create index event_equipment_created_by on public.event_equipment (created_by);
create trigger event_equipment_updated_at before update on public.event_equipment
  for each row execute function public.set_updated_at();

-- Everything that happens to an event and its duties (the audit trail; written by triggers).
create table public.event_activity (
  id             bigint generated always as identity primary key,
  event_id       uuid not null references public.events (id) on delete cascade,
  assignment_id  uuid references public.event_assignments (id) on delete cascade,
  committee_id   uuid references public.committees (id) on delete cascade,
  actor_id       uuid references public.profiles (id) on delete set null,
  action         text not null,
  details        jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now()
);
create index event_activity_event on public.event_activity (event_id, created_at);
create index event_activity_assignment on public.event_activity (assignment_id);
create index event_activity_committee on public.event_activity (committee_id);
create index event_activity_actor on public.event_activity (actor_id);

-- ───────────────────────── Links into existing modules ─────────────────────────
-- Tasks may belong to an event (same edition). Existing tasks keep working with event_id null.
alter table public.tasks add column event_id uuid;
alter table public.tasks add constraint tasks_event_fkey
  foreign key (event_id, edition_id) references public.events (id, edition_id) on delete set null (event_id);
create index tasks_event on public.tasks (event_id, edition_id) where event_id is not null;

-- Event notifications reuse the inbox.
alter table public.notifications add column event_id uuid references public.events (id) on delete cascade;
create index notifications_event on public.notifications (event_id);

-- ───────────────────────── Permission helpers ─────────────────────────
-- Create events: super admin, or coordinator+ in any committee of that edition.
create function public.can_create_events(p_edition uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_super_admin() or exists (
    select 1 from public.memberships
    where profile_id = auth.uid() and edition_id = p_edition and status = 'active' and role >= 'coordinator'
  )
$$;

-- Manage the event itself (details, sessions, status, committees): super admin, coordinator+ of a
-- participating committee, or the creator while they're still coordinator+ somewhere in the edition.
create function public.can_manage_event(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_super_admin() or exists (
    select 1 from public.events e
    where e.id = p_event and (
      (e.created_by = auth.uid() and public.can_create_events(e.edition_id))
      or exists (select 1 from public.event_committees ec
                 where ec.event_id = e.id and public.has_role_at_least(ec.committee_id, 'coordinator', e.edition_id))
    )
  )
$$;

-- Manage one committee's coverage for an event: coordinator+ of THAT committee (never another's).
create function public.can_manage_coverage(p_committee uuid, p_edition uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_role_at_least(p_committee, 'coordinator', p_edition)
$$;

-- Assign a duty: coverage managers anyone active in the committee; team leaders only their own team's members.
create function public.can_assign_duty(p_committee uuid, p_edition uuid, p_team uuid, p_membership uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.can_manage_coverage(p_committee, p_edition)
      or (p_team is not null and public.leads_team(p_team)
          and exists (select 1 from public.team_members tm where tm.team_id = p_team and tm.membership_id = p_membership))
$$;

create function public.can_manage_duty(p_assignment uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.event_assignments a
    where a.id = p_assignment and public.can_assign_duty(a.committee_id, a.edition_id, a.team_id, a.membership_id)
  )
$$;

create function public.is_duty_assignee(p_assignment uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.event_assignments a join public.memberships m on m.id = a.membership_id
    where a.id = p_assignment and m.profile_id = auth.uid()
  )
$$;

create function public.event_id_from_path(p_name text) returns uuid
language sql immutable set search_path = '' as $$
  select case when split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then split_part(p_name, '/', 1)::uuid end
$$;

-- ───────────────────────── Conflicts ─────────────────────────
-- Everything that clashes with a proposed duty window for a member (across all their committees):
--   duty_overlap   another duty at the same place (or no place given) at the same time
--   venue_clash    another duty somewhere else at the same time
--   task_due       an open task of theirs is due inside the window (a warning, not a block)
-- Weekly availability doesn't exist yet, so it isn't checked.
create function public.duty_conflicts(
  p_membership uuid, p_from timestamptz, p_to timestamptz, p_location text default null, p_exclude uuid default null
) returns table (kind text, ref_id uuid, title text, starts_at timestamptz, ends_at timestamptz, location text)
language sql stable security definer set search_path = '' as $$
  with person as (
    select m.profile_id, m.edition_id from public.memberships m
    where m.id = p_membership and public.is_edition_member(m.edition_id)
  )
  select case when nullif(trim(coalesce(a.location, '')), '') is null or nullif(trim(coalesce(p_location, '')), '') is null
                   or lower(trim(a.location)) = lower(trim(p_location)) then 'duty_overlap' else 'venue_clash' end,
         a.id, e.name || ': ' || a.responsibility, coalesce(a.reporting_at, a.starts_at), a.ends_at, a.location
  from person p
  join public.memberships m on m.profile_id = p.profile_id and m.edition_id = p.edition_id
  join public.event_assignments a on a.membership_id = m.id
  join public.events e on e.id = a.event_id
  where a.status not in ('cancelled', 'completed') and e.status <> 'cancelled'
    and a.id is distinct from p_exclude
    and coalesce(a.reporting_at, a.starts_at) < p_to and p_from < a.ends_at
  union all
  select 'task_due', t.id, t.title, t.due_at, t.due_at, null
  from person p
  join public.memberships m on m.profile_id = p.profile_id and m.edition_id = p.edition_id
  join public.task_assignments ta on ta.membership_id = m.id
  join public.tasks t on t.id = ta.task_id
  where t.status in ('assigned', 'accepted', 'in_progress', 'blocked', 'revision_required')
    and t.due_at >= p_from and t.due_at <= p_to
$$;

-- ───────────────────────── Notifications & activity ─────────────────────────
create function public.notify_event(
  p_recipients uuid[], p_kind text, p_title text, p_event uuid, p_link text, p_body text default null, p_dedupe text default null
) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (profile_id, kind, title, body, link, event_id, actor_id, dedupe_key)
  select distinct r, p_kind, p_title, left(p_body, 300), p_link, p_event, auth.uid(), p_dedupe
  from unnest(p_recipients) r
  where r is not null and r is distinct from auth.uid()
  on conflict (profile_id, dedupe_key) where dedupe_key is not null do nothing
$$;

create function public.log_event(
  p_event uuid, p_action text, p_details jsonb default '{}', p_assignment uuid default null, p_committee uuid default null
) returns void
language sql security definer set search_path = '' as $$
  insert into public.event_activity (event_id, assignment_id, committee_id, actor_id, action, details)
  values (p_event, p_assignment, p_committee, auth.uid(), p_action, p_details)
$$;

-- Coordinators+ of a committee (and super admins are not spammed: they see everything anyway).
create function public.committee_manager_profiles(p_committee uuid, p_edition uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(profile_id), '{}') from public.memberships
  where committee_id = p_committee and edition_id = p_edition and status = 'active' and role >= 'coordinator'
$$;

create function public.event_duty_profiles(p_event uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct m.profile_id), '{}') from public.event_assignments a
  join public.memberships m on m.id = a.membership_id
  where a.event_id = p_event and a.status not in ('cancelled', 'completed')
$$;

create function public.membership_profile(p_membership uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select profile_id from public.memberships where id = p_membership
$$;

-- IST label for notification bodies: "12 Dec, 9:30 am".
create function public.ist_label(p_at timestamptz) returns text
language sql immutable set search_path = '' as $$
  select to_char(p_at at time zone 'Asia/Kolkata', 'FMDD Mon, FMHH12:MI am')
$$;

-- ───────────────────────── Triggers ─────────────────────────
-- Sessions keep the event's overall span current.
create function public.event_sessions_span() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_event uuid := coalesce(new.event_id, old.event_id);
begin
  update public.events e set
    starts_at = s.first_start, ends_at = s.last_end
  from (select min(starts_at) first_start, max(ends_at) last_end from public.event_sessions where event_id = v_event) s
  where e.id = v_event and (e.starts_at is distinct from s.first_start or e.ends_at is distinct from s.last_end);
  return null;
end $$;
create trigger event_sessions_span after insert or update or delete on public.event_sessions
  for each row execute function public.event_sessions_span();

create function public.events_after_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_people uuid[];
  v_changed text[];
begin
  if tg_op = 'INSERT' then
    perform public.log_event(new.id, 'created');
    return null;
  end if;
  v_people := public.event_duty_profiles(new.id);
  if new.status is distinct from old.status then
    perform public.log_event(new.id, 'status', jsonb_build_object('from', old.status, 'to', new.status, 'reason', new.cancelled_reason));
    if new.status = 'cancelled' then
      -- Stand everyone down; each duty's own trigger tells its member.
      update public.event_assignments set status = 'cancelled', cancelled_reason = 'Event cancelled'
      where event_id = new.id and status not in ('cancelled', 'completed');
    end if;
  end if;
  if new.status <> 'cancelled' and (new.starts_at is distinct from old.starts_at or new.ends_at is distinct from old.ends_at)
     and old.starts_at is not null then
    perform public.log_event(new.id, 'time', jsonb_build_object('from', old.starts_at, 'to', new.starts_at, 'ends', new.ends_at));
    perform public.notify_event(v_people, 'event_time_changed', 'Event time changed', new.id, '/events/' || new.id,
      new.name || ' now starts ' || public.ist_label(new.starts_at));
  end if;
  if new.venue is distinct from old.venue then
    perform public.log_event(new.id, 'venue', jsonb_build_object('from', old.venue, 'to', new.venue));
    if new.status <> 'cancelled' then
      perform public.notify_event(v_people, 'event_venue_changed', 'Venue changed', new.id, '/events/' || new.id,
        new.name || ' moved to ' || coalesce(new.venue, 'a venue to be announced'));
    end if;
  end if;
  v_changed := array_remove(array[
    case when new.name is distinct from old.name then 'name' end,
    case when new.code is distinct from old.code then 'code' end,
    case when new.description is distinct from old.description then 'description' end,
    case when new.category_id is distinct from old.category_id then 'category' end,
    case when new.venue_details is distinct from old.venue_details then 'venue details' end,
    case when new.coordinator_name is distinct from old.coordinator_name
           or new.coordinator_profile_id is distinct from old.coordinator_profile_id then 'coordinator' end,
    case when new.requirements is distinct from old.requirements then 'requirements' end,
    case when new.instructions is distinct from old.instructions then 'instructions' end,
    case when new.reference_links is distinct from old.reference_links then 'references' end,
    case when new.cover_path is distinct from old.cover_path then 'cover' end,
    case when new.confirmation_required is distinct from old.confirmation_required then 'confirmation' end
  ], null);
  if cardinality(v_changed) > 0 then
    perform public.log_event(new.id, 'edited', jsonb_build_object('fields', v_changed));
  end if;
  return null;
end $$;
create trigger events_after_write after insert or update on public.events
  for each row execute function public.events_after_write();

create function public.event_committees_log() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from public.events where id = old.event_id) then
      perform public.log_event(old.event_id, 'committee_removed', '{}', null, old.committee_id);
    end if;
    return null;
  end if;
  perform public.log_event(new.event_id, case when tg_op = 'INSERT' then 'committee_added' else 'responsibilities' end,
    '{}', null, new.committee_id);
  return null;
end $$;
create trigger event_committees_log after insert or update or delete on public.event_committees
  for each row execute function public.event_committees_log();

create function public.event_requirements_log() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_event uuid; v_committee uuid; v_role uuid; v_count int;
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.events where id = old.event_id) then return null; end if;
    v_event := old.event_id; v_committee := old.committee_id; v_role := old.role_id; v_count := old.required_count;
  else
    v_event := new.event_id; v_committee := new.committee_id; v_role := new.role_id; v_count := new.required_count;
  end if;
  perform public.log_event(v_event, 'requirement_' || lower(tg_op),
    jsonb_build_object('role', (select name from public.coverage_roles where id = v_role), 'count', v_count), null, v_committee);
  return null;
end $$;
create trigger event_requirements_log after insert or update or delete on public.event_requirements
  for each row execute function public.event_requirements_log();

-- Duties: active members only; overlaps refused unless a coordinator+ gives a reason.
create function public.event_assignments_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_clash record;
begin
  if tg_op = 'INSERT' or new.membership_id is distinct from old.membership_id then
    if not exists (select 1 from public.memberships where id = new.membership_id and status = 'active') then
      raise exception 'Only active members can be given duties.' using errcode = 'P0001';
    end if;
  end if;
  if tg_op = 'INSERT' and exists (select 1 from public.events where id = new.event_id and status in ('cancelled', 'completed')) then
    raise exception 'This event is closed; duties can''t be added.' using errcode = 'P0001';
  end if;
  -- A duty for a role the event requires fills that requirement (same session first, then whole-event).
  if new.requirement_id is null and new.role_id is not null then
    select r.id into new.requirement_id from public.event_requirements r
    where r.event_id = new.event_id and r.role_id = new.role_id
      and (r.session_id is null or r.session_id is not distinct from new.session_id)
    order by (r.session_id is not distinct from new.session_id) desc limit 1;
  end if;
  if new.status in ('cancelled', 'completed') then return new; end if;
  -- Only re-check when the who/when/where changed (or a cancelled duty comes back).
  if tg_op = 'UPDATE' and new.membership_id = old.membership_id and new.starts_at = old.starts_at and new.ends_at = old.ends_at
     and new.reporting_at is not distinct from old.reporting_at and new.location is not distinct from old.location
     and old.status not in ('cancelled', 'completed') then
    return new;
  end if;
  select * into v_clash from public.duty_conflicts(new.membership_id, coalesce(new.reporting_at, new.starts_at), new.ends_at,
                                                   new.location, new.id)
  where kind in ('duty_overlap', 'venue_clash') limit 1;
  if found then
    if new.override_reason is null then
      raise exception 'Schedule conflict: already on "%" (% – %). Give an override reason to assign anyway.',
        v_clash.title, public.ist_label(v_clash.starts_at), to_char(v_clash.ends_at at time zone 'Asia/Kolkata', 'FMHH12:MI am')
        using errcode = 'P0001';
    end if;
    if not public.can_manage_coverage(new.committee_id, new.edition_id) then
      raise exception 'Only coordinators and heads can override a schedule conflict.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger event_assignments_check before insert or update on public.event_assignments
  for each row execute function public.event_assignments_check();

create function public.event_assignments_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_event record;
  v_who uuid := public.membership_profile(new.membership_id);
  v_body text;
begin
  select id, name from public.events where id = new.event_id into v_event;
  v_body := v_event.name || ' · ' || new.responsibility || ' · report ' || public.ist_label(coalesce(new.reporting_at, new.starts_at))
            || coalesce(' at ' || new.location, '');
  if tg_op = 'INSERT' then
    perform public.log_event(new.event_id, 'duty_assigned',
      jsonb_build_object('member', v_who, 'responsibility', new.responsibility, 'override', new.override_reason), new.id, new.committee_id);
    if new.status <> 'cancelled' then
      perform public.notify_event(array[v_who], 'duty_assigned', 'New event duty', new.event_id, '/my-events', v_body);
    end if;
    return null;
  end if;

  if new.membership_id is distinct from old.membership_id then
    perform public.log_event(new.event_id, 'duty_reassigned',
      jsonb_build_object('from', public.membership_profile(old.membership_id), 'to', v_who, 'override', new.override_reason),
      new.id, new.committee_id);
    perform public.notify_event(array[public.membership_profile(old.membership_id)], 'duty_reassigned', 'Duty reassigned',
      new.event_id, '/my-events', v_event.name || ' · ' || old.responsibility || ' was handed to someone else');
    if new.status not in ('cancelled', 'completed') then
      perform public.notify_event(array[v_who], 'duty_assigned', 'New event duty', new.event_id, '/my-events', v_body);
    end if;
  elsif new.status = 'cancelled' and old.status <> 'cancelled' then
    perform public.log_event(new.event_id, 'duty_cancelled', jsonb_build_object('reason', new.cancelled_reason), new.id, new.committee_id);
    perform public.notify_event(array[v_who], 'duty_cancelled', 'Duty cancelled', new.event_id, '/my-events',
      v_event.name || ' · ' || new.responsibility || coalesce(' — ' || new.cancelled_reason, ''));
  elsif new.status not in ('cancelled', 'completed') and (
        new.starts_at <> old.starts_at or new.ends_at <> old.ends_at
        or new.reporting_at is distinct from old.reporting_at or new.location is distinct from old.location) then
    perform public.log_event(new.event_id, 'duty_rescheduled', jsonb_build_object(
      'from', jsonb_build_object('starts_at', old.starts_at, 'ends_at', old.ends_at, 'reporting_at', old.reporting_at, 'location', old.location),
      'to', jsonb_build_object('starts_at', new.starts_at, 'ends_at', new.ends_at, 'reporting_at', new.reporting_at, 'location', new.location),
      'override', new.override_reason), new.id, new.committee_id);
    perform public.notify_event(array[v_who], 'duty_changed', 'Duty schedule changed', new.event_id, '/my-events', v_body);
  elsif new.status is distinct from old.status and old.status = 'cancelled' then
    perform public.log_event(new.event_id, 'duty_restored', '{}', new.id, new.committee_id);
    perform public.notify_event(array[v_who], 'duty_assigned', 'Duty back on', new.event_id, '/my-events', v_body);
  elsif new.status is distinct from old.status and 'change_requested' not in (new.status, old.status) then
    -- Change requests log themselves (request + resolution), so their status flips aren't logged twice.
    perform public.log_event(new.event_id, 'duty_' || new.status, '{}', new.id, new.committee_id);
  elsif new.responsibility is distinct from old.responsibility or new.instructions is distinct from old.instructions
        or new.equipment_notes is distinct from old.equipment_notes or new.team_id is distinct from old.team_id then
    perform public.log_event(new.event_id, 'duty_edited', '{}', new.id, new.committee_id);
  end if;
  return null;
end $$;
create trigger event_assignments_after after insert or update on public.event_assignments
  for each row execute function public.event_assignments_after();

-- A change request flags the duty and tells whoever can act on it.
create function public.event_assignment_requests_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a record;
begin
  select ea.*, e.name event_name, t.lead_membership_id from public.event_assignments ea
  join public.events e on e.id = ea.event_id
  left join public.teams t on t.id = ea.team_id
  where ea.id = new.assignment_id into a;
  update public.event_assignments set status = 'change_requested' where id = a.id and status in ('assigned', 'confirmed');
  perform public.log_event(a.event_id, 'change_requested', jsonb_build_object('kind', new.kind, 'message', new.message), a.id, a.committee_id);
  perform public.notify_event(
    public.committee_manager_profiles(a.committee_id, a.edition_id) || public.membership_profile(a.lead_membership_id),
    'duty_change_request', 'Duty change requested', a.event_id, '/events/' || a.event_id || '?tab=duties',
    a.event_name || ' · ' || a.responsibility || ': ' || new.message);
  return null;
end $$;
create trigger event_assignment_requests_after after insert on public.event_assignment_requests
  for each row execute function public.event_assignment_requests_after();

-- An event's tasks must belong to a committee taking part in it.
create function public.tasks_event_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.event_id is not null and not exists (
    select 1 from public.event_committees where event_id = new.event_id and committee_id = new.committee_id
  ) then
    raise exception 'That task''s committee isn''t part of this event.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger tasks_event_check before insert or update of event_id, committee_id on public.tasks
  for each row execute function public.tasks_event_check();

-- ───────────────────────── Workflow functions ─────────────────────────
-- Create an event with its sessions and participating committees in one go (runs as the caller: RLS applies).
create function public.create_event(
  p_code text, p_name text, p_committees uuid[], p_sessions jsonb,   -- [{"title","starts_at","ends_at","venue"}]
  p_category uuid default null, p_description text default null, p_venue text default null, p_venue_details text default null,
  p_coordinator_name text default null, p_coordinator_profile uuid default null, p_requirements text default null,
  p_instructions text default null, p_links jsonb default '[]', p_status public.event_status default 'planning',
  p_confirmation boolean default true
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_id uuid; v_edition uuid := public.active_edition_id();
begin
  if coalesce(jsonb_array_length(p_sessions), 0) = 0 then
    raise exception 'Add at least one date and time.' using errcode = 'P0001';
  end if;
  if coalesce(cardinality(p_committees), 0) = 0 then
    raise exception 'Pick at least one participating committee.' using errcode = 'P0001';
  end if;
  insert into public.events (edition_id, code, name, description, category_id, venue, venue_details, coordinator_name,
                             coordinator_profile_id, requirements, instructions, reference_links, status, confirmation_required)
  values (v_edition, upper(trim(p_code)), trim(p_name), p_description, p_category, p_venue, p_venue_details, p_coordinator_name,
          p_coordinator_profile, p_requirements, p_instructions, coalesce(p_links, '[]'), p_status, p_confirmation)
  returning id into v_id;
  insert into public.event_committees (event_id, committee_id, edition_id)
  select v_id, c, v_edition from (select distinct unnest(p_committees) c) x;
  insert into public.event_sessions (event_id, title, starts_at, ends_at, venue)
  select v_id, nullif(s ->> 'title', ''), (s ->> 'starts_at')::timestamptz, (s ->> 'ends_at')::timestamptz, nullif(s ->> 'venue', '')
  from jsonb_array_elements(p_sessions) s;
  return v_id;
end $$;

-- The assignee confirms their own duty.
create function public.confirm_duty(p_assignment uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_duty_assignee(p_assignment) then
    raise exception 'Only the assigned member can confirm this duty.' using errcode = '42501';
  end if;
  update public.event_assignments set status = 'confirmed', confirmed_at = now()
  where id = p_assignment and status = 'assigned';
  if not found then raise exception 'This duty can''t be confirmed right now.' using errcode = 'P0001'; end if;
end $$;

-- Resolve a change request (coordinators+ of the duty's committee). Approving means "we'll change it":
-- the head then edits or reassigns the duty; either way the duty leaves 'change_requested'.
create function public.resolve_duty_request(p_request uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  select q.*, a.committee_id, a.edition_id, a.event_id, a.confirmed_at, a.responsibility, e.name event_name
  from public.event_assignment_requests q
  join public.event_assignments a on a.id = q.assignment_id
  join public.events e on e.id = a.event_id
  where q.id = p_request into r;
  if not found or not public.can_manage_coverage(r.committee_id, r.edition_id) then
    raise exception 'Only coordinators and heads of this committee can resolve duty requests.' using errcode = '42501';
  end if;
  if r.status <> 'open' then raise exception 'This request was already resolved.' using errcode = 'P0001'; end if;
  update public.event_assignment_requests
  set status = case when p_approve then 'approved' else 'declined' end, resolved_by = auth.uid(), resolved_at = now(),
      resolution_note = nullif(trim(p_note), '')
  where id = p_request;
  update public.event_assignments set status = case when r.confirmed_at is null then 'assigned' else 'confirmed' end
  where id = r.assignment_id and status = 'change_requested';
  perform public.log_event(r.event_id, case when p_approve then 'change_approved' else 'change_declined' end,
    jsonb_build_object('note', nullif(trim(p_note), '')), r.assignment_id, r.committee_id);
  perform public.notify_event(array[r.requested_by], 'duty_change_' || case when p_approve then 'approved' else 'declined' end,
    case when p_approve then 'Change request approved' else 'Change request declined' end, r.event_id, '/my-events',
    r.event_name || ' · ' || r.responsibility || coalesce(' — ' || nullif(trim(p_note), ''), ''));
end $$;

-- Reminders (pg_cron, every 15 min). Each fires once thanks to the dedupe key.
create function public.send_event_reminders() returns int
language plpgsql security definer set search_path = '' as $$
declare v record; v_count int := 0;
begin
  -- Duties starting within 24 hours.
  for v in
    select a.id, a.event_id, a.responsibility, a.location, coalesce(a.reporting_at, a.starts_at) report_at, e.name,
           m.profile_id
    from public.event_assignments a
    join public.events e on e.id = a.event_id
    join public.memberships m on m.id = a.membership_id
    where a.status in ('assigned', 'confirmed', 'change_requested') and e.status not in ('cancelled', 'completed', 'draft')
      and coalesce(a.reporting_at, a.starts_at) between now() and now() + interval '24 hours'
  loop
    perform public.notify_event(array[v.profile_id], 'duty_soon', 'Event duty within 24 hours', v.event_id, '/my-events',
      v.name || ' · ' || v.responsibility || ' · report ' || public.ist_label(v.report_at) || coalesce(' at ' || v.location, ''),
      'duty_soon:' || v.id || ':' || v.report_at);
    v_count := v_count + 1;
  end loop;

  -- Deliverables without a task (tasks send their own reminders) due within 24 hours.
  for v in
    select d.id, d.event_id, d.name, d.due_at, e.name event_name, m.profile_id
    from public.event_deliverables d
    join public.events e on e.id = d.event_id
    join public.memberships m on m.id = d.membership_id
    where d.task_id is null and d.output_url is null and e.status <> 'cancelled'
      and d.due_at between now() and now() + interval '24 hours'
  loop
    perform public.notify_event(array[v.profile_id], 'deliverable_due', 'Deliverable due within 24 hours', v.event_id,
      '/events/' || v.event_id || '?tab=deliverables', v.event_name || ' · ' || v.name,
      'deliverable_due:' || v.id || ':' || v.due_at);
    v_count := v_count + 1;
  end loop;

  -- Mandatory roles still unfilled within 3 days of the event: tell the committee's coordinators+, once a day.
  for v in
    select r.event_id, r.committee_id, r.edition_id, e.name, count(*) gaps
    from public.event_requirements r
    join public.events e on e.id = r.event_id
    where r.mandatory and e.status in ('planning', 'scheduled')
      and e.starts_at between now() and now() + interval '3 days'
      and r.required_count > (select count(*) from public.event_assignments a
                              where a.requirement_id = r.id and a.status not in ('cancelled'))
    group by r.event_id, r.committee_id, r.edition_id, e.name
  loop
    perform public.notify_event(public.committee_manager_profiles(v.committee_id, v.edition_id), 'coverage_gap',
      'Coverage is short', v.event_id, '/events/' || v.event_id || '?tab=' || v.committee_id,
      v.name || ': ' || v.gaps || ' mandatory role' || case when v.gaps > 1 then 's' else '' end || ' not filled',
      'coverage_gap:' || v.event_id || ':' || v.committee_id || ':' || ((now() at time zone 'Asia/Kolkata')::date));
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

create extension if not exists pg_cron;
select cron.schedule('event-reminders', '*/15 * * * *', 'select public.send_event_reminders()');

-- ───────────────────────── Function privileges ─────────────────────────
revoke execute on function public.notify_event(uuid[], text, text, uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.log_event(uuid, text, jsonb, uuid, uuid) from public, anon, authenticated;
revoke execute on function public.committee_manager_profiles(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.event_duty_profiles(uuid) from public, anon, authenticated;
revoke execute on function public.membership_profile(uuid) from public, anon, authenticated;
revoke execute on function public.send_event_reminders() from public, anon, authenticated;
revoke execute on function public.duty_conflicts(uuid, timestamptz, timestamptz, text, uuid) from public, anon;
revoke execute on function public.create_event(text, text, uuid[], jsonb, uuid, text, text, text, text, uuid, text, text, jsonb, public.event_status, boolean) from public, anon;
revoke execute on function public.confirm_duty(uuid) from public, anon;
revoke execute on function public.resolve_duty_request(uuid, boolean, text) from public, anon;

-- ───────────────────────── Column privileges ─────────────────────────
grant insert (event_id), update (event_id) on public.tasks to authenticated;

revoke insert, update on public.events from authenticated;
grant insert (edition_id, code, name, description, category_id, venue, venue_details, coordinator_name, coordinator_profile_id,
              requirements, instructions, reference_links, status, confirmation_required, created_by)
  on public.events to authenticated;
grant update (code, name, description, category_id, cover_path, venue, venue_details, coordinator_name, coordinator_profile_id,
              requirements, instructions, reference_links, status, confirmation_required, cancelled_reason)
  on public.events to authenticated;

revoke insert, update on public.event_assignments from authenticated;
grant insert (event_id, committee_id, edition_id, membership_id, team_id, role_id, requirement_id, session_id, responsibility,
              reporting_at, starts_at, ends_at, location, instructions, equipment_notes, override_reason, assigned_by)
  on public.event_assignments to authenticated;
grant update (membership_id, team_id, role_id, requirement_id, session_id, responsibility, reporting_at, starts_at, ends_at,
              location, instructions, equipment_notes, status, override_reason, cancelled_reason)
  on public.event_assignments to authenticated;

revoke insert, update, delete on public.event_assignment_requests from authenticated;
grant insert (assignment_id, kind, message, requested_by) on public.event_assignment_requests to authenticated;
revoke insert, update, delete on public.event_activity from authenticated;

-- ───────────────────────── RLS ─────────────────────────
alter table public.event_categories enable row level security;
alter table public.coverage_roles enable row level security;
alter table public.deliverable_types enable row level security;
alter table public.events enable row level security;
alter table public.event_sessions enable row level security;
alter table public.event_committees enable row level security;
alter table public.event_requirements enable row level security;
alter table public.event_assignments enable row level security;
alter table public.event_assignment_requests enable row level security;
alter table public.event_content_items enable row level security;
alter table public.event_deliverables enable row level security;
alter table public.event_equipment enable row level security;
alter table public.event_activity enable row level security;

-- Configuration: everyone signed in reads; heads (and super admins) maintain.
create policy "read" on public.event_categories for select to authenticated using (true);
create policy "insert" on public.event_categories for insert to authenticated with check (
  public.is_super_admin() or exists (select 1 from public.memberships where profile_id = (select auth.uid())
    and edition_id = public.active_edition_id() and status = 'active' and role = 'head'));
create policy "update" on public.event_categories for update to authenticated using (
  public.is_super_admin() or exists (select 1 from public.memberships where profile_id = (select auth.uid())
    and edition_id = public.active_edition_id() and status = 'active' and role = 'head'));

create policy "read" on public.coverage_roles for select to authenticated using (true);
create policy "insert" on public.coverage_roles for insert to authenticated with check (public.has_role_at_least(committee_id, 'head'));
create policy "update" on public.coverage_roles for update to authenticated
  using (public.has_role_at_least(committee_id, 'head')) with check (public.has_role_at_least(committee_id, 'head'));

create policy "read" on public.deliverable_types for select to authenticated using (true);
create policy "insert" on public.deliverable_types for insert to authenticated with check (public.has_role_at_least(committee_id, 'head'));
create policy "update" on public.deliverable_types for update to authenticated
  using (public.has_role_at_least(committee_id, 'head')) with check (public.has_role_at_least(committee_id, 'head'));

-- Events: the whole edition sees the fest schedule; only that edition.
create policy "read" on public.events for select to authenticated using (public.is_edition_member(edition_id));
create policy "insert" on public.events for insert to authenticated
  with check (public.can_create_events(edition_id) and created_by = (select auth.uid()));
create policy "update" on public.events for update to authenticated
  using (public.can_manage_event(id)) with check (public.can_manage_event(id));
create policy "delete" on public.events for delete to authenticated using (
  public.is_super_admin() or (status = 'draft' and public.can_manage_event(id)));

create policy "read" on public.event_sessions for select to authenticated
  using (exists (select 1 from public.events e where e.id = event_id and public.is_edition_member(e.edition_id)));
create policy "insert" on public.event_sessions for insert to authenticated with check (public.can_manage_event(event_id));
create policy "update" on public.event_sessions for update to authenticated
  using (public.can_manage_event(event_id)) with check (public.can_manage_event(event_id));
create policy "delete" on public.event_sessions for delete to authenticated using (public.can_manage_event(event_id));

-- A committee joins an event when an event manager adds it or its own coordinator+ opts in; only the
-- committee itself (or super admin) can withdraw or edit its responsibilities.
create policy "read" on public.event_committees for select to authenticated using (public.is_edition_member(edition_id));
create policy "insert" on public.event_committees for insert to authenticated
  with check (public.can_manage_event(event_id) or public.can_manage_coverage(committee_id, edition_id));
create policy "update" on public.event_committees for update to authenticated
  using (public.can_manage_coverage(committee_id, edition_id)) with check (public.can_manage_coverage(committee_id, edition_id));
create policy "delete" on public.event_committees for delete to authenticated using (public.can_manage_coverage(committee_id, edition_id));

create policy "read" on public.event_requirements for select to authenticated using (public.is_edition_member(edition_id));
create policy "insert" on public.event_requirements for insert to authenticated with check (public.can_manage_coverage(committee_id, edition_id));
create policy "update" on public.event_requirements for update to authenticated
  using (public.can_manage_coverage(committee_id, edition_id)) with check (public.can_manage_coverage(committee_id, edition_id));
create policy "delete" on public.event_requirements for delete to authenticated using (public.can_manage_coverage(committee_id, edition_id));

-- Duties: everyone in the edition can read the duty sheet; only that committee's managers (or the
-- team's leader, for their teammates) write. No deletes: duties are cancelled so history survives.
create policy "read" on public.event_assignments for select to authenticated using (public.is_edition_member(edition_id));
create policy "insert" on public.event_assignments for insert to authenticated
  with check (public.can_assign_duty(committee_id, edition_id, team_id, membership_id) and assigned_by = (select auth.uid()));
create policy "update" on public.event_assignments for update to authenticated
  using (public.can_assign_duty(committee_id, edition_id, team_id, membership_id))
  with check (public.can_assign_duty(committee_id, edition_id, team_id, membership_id));

create policy "read" on public.event_assignment_requests for select to authenticated
  using (requested_by = (select auth.uid()) or public.can_manage_duty(assignment_id));
create policy "insert" on public.event_assignment_requests for insert to authenticated
  with check (requested_by = (select auth.uid()) and public.is_duty_assignee(assignment_id)
              and exists (select 1 from public.event_assignments a where a.id = assignment_id and a.status in ('assigned', 'confirmed')));

create policy "read" on public.event_content_items for select to authenticated using (public.is_edition_member(edition_id));
create policy "insert" on public.event_content_items for insert to authenticated with check (public.can_manage_coverage(committee_id, edition_id));
create policy "update" on public.event_content_items for update to authenticated
  using (public.can_manage_coverage(committee_id, edition_id)) with check (public.can_manage_coverage(committee_id, edition_id));
create policy "delete" on public.event_content_items for delete to authenticated using (public.can_manage_coverage(committee_id, edition_id));

create policy "read" on public.event_deliverables for select to authenticated using (public.is_edition_member(edition_id));
create policy "insert" on public.event_deliverables for insert to authenticated with check (public.can_manage_coverage(committee_id, edition_id));
create policy "update" on public.event_deliverables for update to authenticated
  using (public.can_manage_coverage(committee_id, edition_id)) with check (public.can_manage_coverage(committee_id, edition_id));
create policy "delete" on public.event_deliverables for delete to authenticated using (public.can_manage_coverage(committee_id, edition_id));

create policy "read" on public.event_equipment for select to authenticated using (public.is_edition_member(edition_id));
create policy "insert" on public.event_equipment for insert to authenticated with check (public.can_manage_coverage(committee_id, edition_id));
create policy "update" on public.event_equipment for update to authenticated
  using (public.can_manage_coverage(committee_id, edition_id)) with check (public.can_manage_coverage(committee_id, edition_id));
create policy "delete" on public.event_equipment for delete to authenticated using (public.can_manage_coverage(committee_id, edition_id));

create policy "read" on public.event_activity for select to authenticated
  using (exists (select 1 from public.events e where e.id = event_id and public.is_edition_member(e.edition_id)));

-- ───────────────────────── Storage: event covers ─────────────────────────
-- Posters are meant to be seen: public-read bucket, path <event id>/<file>, images ≤ 5 MB, written by event managers.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('event-covers', 'event-covers', true, 5 * 1024 * 1024, array['image/jpeg', 'image/png', 'image/webp']);

create policy "event covers insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'event-covers' and public.can_manage_event(public.event_id_from_path(name)));
create policy "event covers update" on storage.objects for update to authenticated
  using (bucket_id = 'event-covers' and public.can_manage_event(public.event_id_from_path(name)));
create policy "event covers delete" on storage.objects for delete to authenticated
  using (bucket_id = 'event-covers' and public.can_manage_event(public.event_id_from_path(name)));

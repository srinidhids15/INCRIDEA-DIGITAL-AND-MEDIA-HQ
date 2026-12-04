-- Phase 5: Collaboration & Asset Library.
-- Projects group existing work across committees (tasks stay the only place work is assigned/approved).
-- Assets are files or external links with preserved versions; approval comes from the linked task when there is one.

-- tasks/events need an (id, edition_id) key so links can't cross editions.
alter table public.tasks add constraint tasks_id_edition_key unique (id, edition_id);

-- ═════════════════════════ Projects ═════════════════════════
create table public.projects (
  id            uuid primary key default gen_random_uuid(),
  edition_id    uuid not null references public.editions (id) on delete cascade,
  committee_id  uuid not null references public.committees (id) on delete cascade,  -- lead committee
  name          text not null check (char_length(name) between 3 and 120),
  description   text check (char_length(description) <= 5000),
  cover_path    text check (cover_path like 'projects/' || id::text || '/%'),
  owner_id      uuid not null references public.profiles (id),
  starts_on     date,
  target_on     date,
  priority      public.task_priority not null default 'normal',
  status        text not null default 'active' check (status in ('planning', 'active', 'on_hold', 'completed', 'cancelled')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (target_on is null or starts_on is null or target_on >= starts_on),
  unique (id, edition_id),
  foreign key (edition_id, committee_id) references public.edition_committees on delete cascade
);
create index projects_edition on public.projects (edition_id, status);
create index projects_committee on public.projects (committee_id, edition_id);
create index projects_owner on public.projects (owner_id);
create trigger projects_updated_at before update on public.projects for each row execute function public.set_updated_at();

-- Participating committees: invited by a project owner, joined when that committee's coordinator/head accepts.
create table public.project_committees (
  project_id    uuid not null,
  committee_id  uuid not null references public.committees (id) on delete cascade,
  edition_id    uuid not null,
  status        text not null default 'invited' check (status in ('invited', 'joined')),
  invited_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  primary key (project_id, committee_id),
  foreign key (project_id, edition_id) references public.projects (id, edition_id) on delete cascade,
  foreign key (edition_id, committee_id) references public.edition_committees on delete cascade
);
create index project_committees_committee on public.project_committees (committee_id, edition_id);
create index project_committees_scope on public.project_committees (project_id, edition_id);
create index project_committees_invited_by on public.project_committees (invited_by);

-- Members come from a participating committee (FK), keyed by membership so edition/committee can't drift.
create table public.project_members (
  project_id     uuid not null,
  membership_id  uuid not null,
  committee_id   uuid not null,
  edition_id     uuid not null,
  role           text not null default 'contributor' check (role in ('owner', 'contributor', 'viewer')),
  added_by       uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  primary key (project_id, membership_id),
  foreign key (project_id, committee_id) references public.project_committees (project_id, committee_id) on delete cascade,
  foreign key (membership_id, edition_id, committee_id) references public.memberships (id, edition_id, committee_id) on delete cascade
);
create index project_members_membership on public.project_members (membership_id, edition_id, committee_id);
create index project_members_committee on public.project_members (project_id, committee_id);
create index project_members_added_by on public.project_members (added_by);

create table public.project_tasks (
  project_id  uuid not null,
  task_id     uuid not null,
  edition_id  uuid not null,
  added_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (project_id, task_id),
  foreign key (project_id, edition_id) references public.projects (id, edition_id) on delete cascade,
  foreign key (task_id, edition_id) references public.tasks (id, edition_id) on delete cascade
);
create index project_tasks_task on public.project_tasks (task_id, edition_id);
create index project_tasks_scope on public.project_tasks (project_id, edition_id);
create index project_tasks_added_by on public.project_tasks (added_by);

create table public.project_events (
  project_id  uuid not null,
  event_id    uuid not null,
  edition_id  uuid not null,
  added_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (project_id, event_id),
  foreign key (project_id, edition_id) references public.projects (id, edition_id) on delete cascade,
  foreign key (event_id, edition_id) references public.events (id, edition_id) on delete cascade
);
create index project_events_event on public.project_events (event_id, edition_id);
create index project_events_scope on public.project_events (project_id, edition_id);
create index project_events_added_by on public.project_events (added_by);

-- Updates (posts) and their comments. Announcements are updates only owners may post; owners pin.
create table public.project_posts (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects (id) on delete cascade,
  kind        text not null default 'update' check (kind in ('update', 'announcement')),
  body        text not null check (char_length(body) between 1 and 5000),
  links       text[] not null default '{}' check (cardinality(links) <= 10),
  mentions    uuid[] not null default '{}',
  pinned      boolean not null default false,
  author_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  edited_at   timestamptz
);
create index project_posts_project on public.project_posts (project_id, pinned desc, created_at desc);
create index project_posts_author on public.project_posts (author_id);

create table public.project_comments (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references public.project_posts (id) on delete cascade,
  project_id  uuid not null references public.projects (id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 2000),
  mentions    uuid[] not null default '{}',
  author_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index project_comments_post on public.project_comments (post_id, created_at);
create index project_comments_project on public.project_comments (project_id);
create index project_comments_author on public.project_comments (author_id);

-- ───────── project permission helpers ─────────
-- My strongest role on a project through any of my active memberships ('owner' > 'contributor' > 'viewer').
create function public.project_role(p_project uuid) returns text
language sql stable security definer set search_path = '' as $$
  select pm.role from public.project_members pm
  join public.memberships m on m.id = pm.membership_id
  where pm.project_id = p_project and m.profile_id = auth.uid() and m.status = 'active'
  order by case pm.role when 'owner' then 1 when 'contributor' then 2 else 3 end limit 1
$$;
-- See a project: its members, Super Admin, or coordinators/heads of a committee invited to or part of it.
create function public.can_view_project(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_super_admin() or public.project_role(p_project) is not null or exists (
    select 1 from public.project_committees pc
    where pc.project_id = p_project and public.has_role_at_least(pc.committee_id, 'coordinator', pc.edition_id))
$$;
-- Run the workspace: owners, the lead committee's head, Super Admin.
create function public.can_manage_project(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_super_admin() or public.project_role(p_project) = 'owner' or exists (
    select 1 from public.projects p where p.id = p_project and public.has_role_at_least(p.committee_id, 'head', p.edition_id))
$$;
create function public.can_contribute_project(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.can_manage_project(p_project) or public.project_role(p_project) = 'contributor'
$$;
-- A committee's coordinators/heads manage their own committee's participation (accept, leave, staff it).
create function public.manages_project_committee(p_project uuid, p_committee uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.project_committees pc
                 where pc.project_id = p_project and pc.committee_id = p_committee
                   and public.has_role_at_least(p_committee, 'coordinator', pc.edition_id))
$$;

-- ═════════════════════════ Assets ═════════════════════════
create table public.asset_categories (
  id          uuid primary key default gen_random_uuid(),
  group_name  text not null check (char_length(group_name) between 1 and 40),
  name        text not null check (char_length(name) between 1 and 60),
  sort_order  int not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (group_name, name)
);

create table public.asset_collections (
  id           uuid primary key default gen_random_uuid(),
  edition_id   uuid not null references public.editions (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 80),
  description  text check (char_length(description) <= 500),
  created_by   uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (edition_id, name),
  unique (id, edition_id)
);
create index asset_collections_created_by on public.asset_collections (created_by);

create table public.assets (
  id                     uuid primary key default gen_random_uuid(),
  edition_id             uuid not null,
  committee_id           uuid not null references public.committees (id) on delete cascade,  -- owning committee
  category_id            uuid references public.asset_categories (id) on delete set null,
  name                   text not null check (char_length(name) between 1 and 160),
  description            text check (char_length(description) <= 2000),
  tags                   text[] not null default '{}' check (cardinality(tags) <= 20),
  -- edition: everyone in the edition · committee: the owning committee + members of linked projects
  -- restricted: owning committee's coordinators/heads and the uploader
  visibility             text not null default 'committee' check (visibility in ('edition', 'committee', 'restricted')),
  status                 text not null default 'draft' check (status in ('draft', 'under_review', 'approved', 'published', 'archived')),
  status_before_archive  text check (status_before_archive in ('draft', 'under_review', 'approved', 'published')),
  -- Usage clearance. Anything beyond internal needs an approved/published asset.
  clearance              text not null default 'internal' check (clearance in ('internal', 'social', 'public', 'restricted')),
  task_id                uuid,  -- associated task: approval state is derived from it
  -- Current version, denormalised for search and thumbnails.
  current_version        int not null default 0,
  file_kind              text check (file_kind in ('file', 'link')),
  file_name              text,
  mime_type              text,
  storage_path           text,
  url                    text,
  created_by             uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  check (clearance in ('internal', 'restricted') or status in ('approved', 'published') or (status = 'archived' and status_before_archive in ('approved', 'published'))),
  unique (id, edition_id),
  foreign key (edition_id, committee_id) references public.edition_committees on delete cascade,
  foreign key (task_id, edition_id) references public.tasks (id, edition_id) on delete set null (task_id)
);
create index assets_scope on public.assets (edition_id, committee_id, created_at desc);
create index assets_edition_created on public.assets (edition_id, created_at desc);
create index assets_category on public.assets (category_id);
create index assets_committee on public.assets (committee_id);
create index assets_task on public.assets (task_id, edition_id);
create index assets_created_by on public.assets (created_by);
create index assets_tags on public.assets using gin (tags);
create trigger assets_updated_at before update on public.assets for each row execute function public.set_updated_at();

-- Versions are append-only: a new upload never overwrites an earlier file.
create table public.asset_versions (
  id             uuid primary key default gen_random_uuid(),
  asset_id       uuid not null references public.assets (id) on delete cascade,
  version        int not null default 0,  -- set by asset_versions_before()
  kind           text not null check (kind in ('file', 'link')),
  storage_path   text,
  url            text check (url ~ '^https?://' and char_length(url) <= 1000),
  file_name      text check (char_length(file_name) <= 200),
  mime_type      text check (char_length(mime_type) <= 100),
  size_bytes     bigint check (size_bytes between 1 and 52428800),
  note           text check (char_length(note) <= 500),
  task_id        uuid references public.tasks (id) on delete set null,
  submission_id  uuid references public.task_submissions (id) on delete set null,
  uploaded_by    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at     timestamptz not null default now(),
  unique (asset_id, version),
  check ((kind = 'link' and url is not null and storage_path is null)
      or (kind = 'file' and url is null and storage_path like asset_id::text || '/%' and mime_type is not null and size_bytes is not null))
);
create index asset_versions_task on public.asset_versions (task_id);
create index asset_versions_submission on public.asset_versions (submission_id);
create index asset_versions_uploaded_by on public.asset_versions (uploaded_by);

-- One asset, many contexts (projects, events, tasks, collections), without copying the file.
create table public.asset_links (
  id             uuid primary key default gen_random_uuid(),
  asset_id       uuid not null,
  edition_id     uuid not null,
  project_id     uuid,
  event_id       uuid,
  task_id        uuid,
  collection_id  uuid,
  added_by       uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  check (num_nonnulls(project_id, event_id, task_id, collection_id) = 1),
  foreign key (asset_id, edition_id) references public.assets (id, edition_id) on delete cascade,
  foreign key (project_id, edition_id) references public.projects (id, edition_id) on delete cascade,
  foreign key (event_id, edition_id) references public.events (id, edition_id) on delete cascade,
  foreign key (task_id, edition_id) references public.tasks (id, edition_id) on delete cascade,
  foreign key (collection_id, edition_id) references public.asset_collections (id, edition_id) on delete cascade
);
create unique index asset_links_unique on public.asset_links
  (asset_id, coalesce(project_id, event_id, task_id, collection_id));
create index asset_links_asset on public.asset_links (asset_id, edition_id);
create index asset_links_project on public.asset_links (project_id, edition_id) where project_id is not null;
create index asset_links_event on public.asset_links (event_id, edition_id) where event_id is not null;
create index asset_links_task on public.asset_links (task_id, edition_id) where task_id is not null;
create index asset_links_collection on public.asset_links (collection_id, edition_id) where collection_id is not null;
create index asset_links_added_by on public.asset_links (added_by);

-- ───────── asset permission helpers ─────────
create function public.can_view_asset(p_asset uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.assets a
    where a.id = p_asset and (
      public.is_super_admin()
      or a.created_by = auth.uid()
      or public.has_role_at_least(a.committee_id, 'coordinator', a.edition_id)
      or (a.visibility = 'edition' and public.is_edition_member(a.edition_id))
      or (a.visibility = 'committee' and (
            public.my_role(a.committee_id, a.edition_id) is not null
            or exists (select 1 from public.asset_links l where l.asset_id = a.id and l.project_id is not null
                       and public.can_view_project(l.project_id))))))
$$;
-- Edit metadata, add versions and links: the uploader, the owning committee's coordinators/heads, Super Admin,
-- and the assignees of the associated task.
create function public.can_edit_asset(p_asset uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.assets a
    where a.id = p_asset and (
      public.is_super_admin()
      or (a.created_by = auth.uid() and public.my_role(a.committee_id, a.edition_id) is not null)
      or public.has_role_at_least(a.committee_id, 'coordinator', a.edition_id)
      or (a.task_id is not null and public.is_task_assignee(a.task_id))))
$$;
create function public.curates_assets(p_asset uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.assets a where a.id = p_asset
                 and public.has_role_at_least(a.committee_id, 'coordinator', a.edition_id))
$$;

-- ═════════════════════════ Activity & notifications ═════════════════════════
create table public.collab_activity (
  id          uuid primary key default gen_random_uuid(),
  edition_id  uuid not null references public.editions (id) on delete cascade,
  project_id  uuid references public.projects (id) on delete cascade,
  asset_id    uuid references public.assets (id) on delete cascade,
  actor_id    uuid references public.profiles (id) on delete set null,
  action      text not null,
  details     jsonb not null default '{}',
  created_at  timestamptz not null default now(),
  check (project_id is not null or asset_id is not null)
);
create index collab_activity_project on public.collab_activity (project_id, created_at desc);
create index collab_activity_asset on public.collab_activity (asset_id, created_at desc);
create index collab_activity_edition on public.collab_activity (edition_id);
create index collab_activity_actor on public.collab_activity (actor_id);

alter table public.notifications add column project_id uuid references public.projects (id) on delete cascade;
create index notifications_project on public.notifications (project_id);

create function public.log_collab(p_edition uuid, p_project uuid, p_asset uuid, p_action text, p_details jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.collab_activity (edition_id, project_id, asset_id, actor_id, action, details)
  values (p_edition, p_project, p_asset, auth.uid(), p_action, coalesce(p_details, '{}'))
$$;

create function public.notify_collab(
  p_recipients uuid[], p_kind text, p_title text, p_link text, p_body text default null, p_project uuid default null, p_dedupe text default null
) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (profile_id, kind, title, body, link, project_id, actor_id, dedupe_key)
  select distinct r, p_kind, p_title, left(p_body, 300), p_link, p_project, auth.uid(), p_dedupe
  from unnest(p_recipients) r
  where r is not null and r is distinct from auth.uid()
  on conflict (profile_id, dedupe_key) where dedupe_key is not null do nothing
$$;

create function public.project_member_profiles(p_project uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct m.profile_id), '{}') from public.project_members pm
  join public.memberships m on m.id = pm.membership_id where pm.project_id = p_project and m.status = 'active'
$$;
-- Only mentioned people who can see the project are notified (so a mention never reveals it).
create function public.project_mentionable(p_project uuid, p_people uuid[]) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(x), '{}') from unnest(p_people) x
  where x = any (public.project_member_profiles(p_project))
$$;

-- ───────── workflow functions ─────────
-- Create a project led by one of your committees (coordinator+), with you as owner.
create function public.create_project(
  p_committee uuid, p_name text, p_description text default null, p_starts_on date default null, p_target_on date default null,
  p_priority public.task_priority default 'normal', p_status text default 'active'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_ed uuid := public.active_edition_id(); v_id uuid; v_membership uuid;
begin
  if not public.has_role_at_least(p_committee, 'coordinator', v_ed) then
    raise exception 'Only coordinators and heads can start a project for their committee.' using errcode = '42501';
  end if;
  insert into public.projects (edition_id, committee_id, name, description, owner_id, starts_on, target_on, priority, status)
  values (v_ed, p_committee, trim(p_name), nullif(trim(coalesce(p_description, '')), ''), auth.uid(), p_starts_on, p_target_on, p_priority, p_status)
  returning id into v_id;
  insert into public.project_committees (project_id, committee_id, edition_id, status) values (v_id, p_committee, v_ed, 'joined');
  select id into v_membership from public.memberships
  where profile_id = auth.uid() and committee_id = p_committee and edition_id = v_ed and status = 'active';
  if v_membership is not null then  -- Super Admin without a membership owns it through their global role
    insert into public.project_members (project_id, membership_id, committee_id, edition_id, role)
    values (v_id, v_membership, p_committee, v_ed, 'owner');
  end if;
  perform public.log_collab(v_ed, v_id, null, 'project_created', jsonb_build_object('name', p_name));
  return v_id;
end $$;

create function public.pin_project_post(p_post uuid, p_pinned boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_project uuid;
begin
  select project_id into v_project from public.project_posts where id = p_post;
  if v_project is null or not public.can_manage_project(v_project) then
    raise exception 'Only project owners can pin updates.' using errcode = '42501';
  end if;
  update public.project_posts set pinned = p_pinned where id = p_post;
end $$;

-- Linked tasks as a read-only summary for everyone who can see the project. Seeing the summary never grants
-- access to the task itself (that stays with the task's committee).
create function public.project_task_summaries(p_project uuid)
returns table (task_id uuid, title text, status public.task_status, due_at timestamptz, committee_id uuid, can_open boolean)
language sql stable security definer set search_path = '' as $$
  select t.id, t.title, t.status, t.due_at, t.committee_id, public.can_view_task(t.id)
  from public.project_tasks pt join public.tasks t on t.id = pt.task_id
  where pt.project_id = p_project and public.can_view_project(p_project)
  order by t.due_at nulls last
$$;

-- Linked-task progress for the project list, counted the same way for every viewer of the project.
create function public.project_progress(p_edition uuid)
returns table (project_id uuid, done int, total int)
language sql stable security definer set search_path = '' as $$
  select pt.project_id,
         count(*) filter (where t.status in ('approved', 'completed'))::int,
         count(*) filter (where t.status <> 'cancelled')::int
  from public.project_tasks pt join public.tasks t on t.id = pt.task_id
  where pt.edition_id = p_edition and public.can_view_project(pt.project_id)
  group by pt.project_id
$$;

-- Status and clearance changes go through here so they never contradict the task workflow.
create function public.task_asset_status(p_status public.task_status) returns text
language sql immutable set search_path = '' as $$
  select case when p_status in ('submitted', 'under_review') then 'under_review'
              when p_status in ('approved', 'completed') then 'approved' else 'draft' end
$$;

create function public.set_asset_status(p_asset uuid, p_status text default null, p_clearance text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.assets; v_status text; v_clear text;
begin
  select * into a from public.assets where id = p_asset for update;
  if a.id is null or not public.can_edit_asset(p_asset) then
    raise exception 'You can''t change this asset.' using errcode = '42501';
  end if;
  v_status := coalesce(p_status, a.status);
  v_clear := coalesce(p_clearance, a.clearance);
  if v_status is distinct from a.status then
    if v_status = 'archived' then
      update public.assets set status_before_archive = a.status, status = 'archived' where id = p_asset;
      perform public.log_collab(a.edition_id, null, p_asset, 'asset_archived');
      return;
    elsif a.status = 'archived' then
      if p_status <> 'restore' then raise exception 'Restore the asset first.' using errcode = 'P0001'; end if;
      v_status := case when a.task_id is not null
                       then public.task_asset_status((select status from public.tasks where id = a.task_id))
                       else coalesce(a.status_before_archive, 'draft') end;
      if a.status_before_archive = 'published' and v_status = 'approved' then v_status := 'published'; end if;
      update public.assets set status = v_status, status_before_archive = null where id = p_asset;
      perform public.log_collab(a.edition_id, null, p_asset, 'asset_restored', jsonb_build_object('status', v_status));
      return;
    elsif a.task_id is not null and not (v_status = 'published' and a.status = 'approved') then
      raise exception 'This asset''s review follows its task. Change the task''s status instead.' using errcode = 'P0001';
    elsif v_status in ('approved', 'published') and not public.curates_assets(p_asset) and not public.is_super_admin() then
      raise exception 'Only coordinators and heads can approve or publish assets.' using errcode = '42501';
    elsif v_status = 'published' and a.status not in ('approved', 'published') then
      raise exception 'Only approved assets can be published.' using errcode = 'P0001';
    end if;
  end if;
  if v_clear is distinct from a.clearance then
    if not public.curates_assets(p_asset) and not public.is_super_admin() then
      raise exception 'Only coordinators and heads can set usage clearance.' using errcode = '42501';
    end if;
    if v_clear in ('social', 'public') and v_status not in ('approved', 'published') then
      raise exception 'Only approved assets can be cleared for social media or public use.' using errcode = 'P0001';
    end if;
  end if;
  -- Losing approval also withdraws any social/public clearance.
  if v_status not in ('approved', 'published') and v_clear in ('social', 'public') then v_clear := 'internal'; end if;
  update public.assets set status = v_status, clearance = v_clear where id = p_asset;
  perform public.log_collab(a.edition_id, null, p_asset, 'asset_status',
    jsonb_build_object('from', a.status, 'to', v_status, 'clearance', v_clear));
  if v_status is distinct from a.status and v_status in ('approved', 'published') then
    perform public.notify_collab(array[a.created_by], 'asset_status', 'Asset ' || v_status, '/assets/' || p_asset, a.name, null,
      'asset:' || p_asset || ':' || v_status);
  end if;
end $$;

-- ───────── triggers: validation, versions, sync with tasks, activity, notifications ─────────
create function public.projects_after_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    perform public.log_collab(new.edition_id, new.id, null, 'project_status', jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  return null;
end $$;
create trigger projects_after_update after update on public.projects for each row execute function public.projects_after_update();

create function public.project_committees_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from public.projects where id = old.project_id and committee_id = old.committee_id) then
      raise exception 'The lead committee can''t leave its own project.' using errcode = 'P0001';
    end if;
    perform public.log_collab(old.edition_id, old.project_id, null, 'committee_removed', jsonb_build_object('committee', old.committee_id));
    return null;
  end if;
  select name into v_name from public.projects where id = new.project_id;
  if tg_op = 'INSERT' and new.status = 'invited' then
    perform public.log_collab(new.edition_id, new.project_id, null, 'committee_invited', jsonb_build_object('committee', new.committee_id));
    perform public.notify_collab(public.committee_manager_profiles(new.committee_id, new.edition_id), 'project_invite',
      'Project invitation', '/projects/' || new.project_id, v_name, new.project_id, 'project-invite:' || new.project_id || ':' || new.committee_id);
  elsif tg_op = 'UPDATE' and new.status = 'joined' and old.status = 'invited' then
    perform public.log_collab(new.edition_id, new.project_id, null, 'committee_joined', jsonb_build_object('committee', new.committee_id));
    perform public.notify_collab(array(select owner_id from public.projects where id = new.project_id), 'project_joined',
      'A committee joined your project', '/projects/' || new.project_id, v_name, new.project_id);
  end if;
  return null;
end $$;
create trigger project_committees_after after insert or update or delete on public.project_committees
  for each row execute function public.project_committees_after();

create function public.project_members_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    if tg_op = 'INSERT' and not exists (select 1 from public.memberships where id = new.membership_id and status = 'active') then
      raise exception 'Only active members can join a project.' using errcode = 'P0001';
    end if;
    if not exists (select 1 from public.project_committees where project_id = new.project_id and committee_id = new.committee_id and status = 'joined') then
      raise exception 'That committee hasn''t joined the project yet.' using errcode = 'P0001';
    end if;
  end if;
  -- Never leave a project without an owner.
  if (tg_op = 'DELETE' or (tg_op = 'UPDATE' and new.role <> 'owner')) and old.role = 'owner'
     and exists (select 1 from public.projects where id = old.project_id)
     and not exists (select 1 from public.project_members where project_id = old.project_id and role = 'owner' and membership_id <> old.membership_id) then
    raise exception 'A project needs at least one owner.' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger project_members_check before insert or update or delete on public.project_members
  for each row execute function public.project_members_check();

create function public.project_members_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_who uuid; v_name text; v_row public.project_members;
begin
  v_row := case when tg_op = 'DELETE' then old else new end;
  select profile_id into v_who from public.memberships where id = v_row.membership_id;
  select name into v_name from public.projects where id = v_row.project_id;
  if v_name is null then return null; end if;  -- project being deleted
  if tg_op = 'INSERT' then
    perform public.log_collab(new.edition_id, new.project_id, null, 'member_added', jsonb_build_object('member', v_who, 'role', new.role));
    perform public.notify_collab(array[v_who], 'project_member', 'Added to a project', '/projects/' || new.project_id,
      v_name || ' · ' || new.role, new.project_id);
  elsif tg_op = 'UPDATE' and new.role <> old.role then
    perform public.log_collab(new.edition_id, new.project_id, null, 'member_role', jsonb_build_object('member', v_who, 'role', new.role));
    perform public.notify_collab(array[v_who], 'project_member', 'Your project role changed', '/projects/' || new.project_id,
      v_name || ' · ' || new.role, new.project_id);
  elsif tg_op = 'DELETE' then
    perform public.log_collab(old.edition_id, old.project_id, null, 'member_removed', jsonb_build_object('member', v_who));
    perform public.notify_collab(array[v_who], 'project_member', 'Removed from a project', '/projects/' || old.project_id, v_name, old.project_id);
  end if;
  return null;
end $$;
create trigger project_members_after after insert or update or delete on public.project_members
  for each row execute function public.project_members_after();

create function public.project_links_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.log_collab(new.edition_id, new.project_id, null,
    case tg_table_name when 'project_tasks' then 'task_linked' else 'event_linked' end,
    jsonb_build_object('id', case tg_table_name when 'project_tasks' then to_jsonb(new) ->> 'task_id' else to_jsonb(new) ->> 'event_id' end));
  return null;
end $$;
create trigger project_tasks_after after insert on public.project_tasks for each row execute function public.project_links_after();
create trigger project_events_after after insert on public.project_events for each row execute function public.project_links_after();

create function public.project_posts_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p public.projects; v_mentioned uuid[];
begin
  select * into p from public.projects where id = new.project_id;
  v_mentioned := public.project_mentionable(new.project_id, new.mentions);
  perform public.log_collab(p.edition_id, p.id, null, case new.kind when 'announcement' then 'announcement_posted' else 'update_posted' end,
    jsonb_build_object('post', new.id));
  perform public.notify_collab(v_mentioned, 'project_mention', 'You were mentioned in ' || p.name, '/projects/' || p.id || '?tab=updates',
    left(new.body, 200), p.id);
  perform public.notify_collab(array(select unnest(public.project_member_profiles(p.id)) except select unnest(v_mentioned)),
    'project_update', case new.kind when 'announcement' then 'Announcement: ' else 'Project update: ' end || p.name,
    '/projects/' || p.id || '?tab=updates', left(new.body, 200), p.id);
  return null;
end $$;
create trigger project_posts_after after insert on public.project_posts for each row execute function public.project_posts_after();

create function public.project_comments_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_post public.project_posts; v_mentioned uuid[]; v_name text;
begin
  select * into v_post from public.project_posts where id = new.post_id;
  if v_post.project_id is distinct from new.project_id then
    raise exception 'Comment and update belong to different projects.' using errcode = 'P0001';
  end if;
  select name into v_name from public.projects where id = new.project_id;
  v_mentioned := public.project_mentionable(new.project_id, new.mentions);
  perform public.notify_collab(v_mentioned, 'project_mention', 'You were mentioned in ' || v_name, '/projects/' || new.project_id || '?tab=updates',
    left(new.body, 200), new.project_id);
  perform public.notify_collab(array(select v_post.author_id except select unnest(v_mentioned)), 'project_comment', 'New comment on your update',
    '/projects/' || new.project_id || '?tab=updates', left(new.body, 200), new.project_id);
  return new;
end $$;
create trigger project_comments_check before insert on public.project_comments for each row execute function public.project_comments_check();

-- Assets: an associated task must be one the editor can see, and its workflow sets the review state.
create function public.assets_before() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.current_version := 0;
    new.file_kind := null; new.file_name := null; new.mime_type := null; new.storage_path := null; new.url := null;
  end if;
  if new.task_id is not null and (tg_op = 'INSERT' or new.task_id is distinct from old.task_id) then
    if not public.can_view_task(new.task_id) then
      raise exception 'You can only associate tasks you can see.' using errcode = '42501';
    end if;
    if new.status <> 'archived' then
      new.status := public.task_asset_status((select status from public.tasks where id = new.task_id));
      if new.status not in ('approved', 'published') and new.clearance in ('social', 'public') then new.clearance := 'internal'; end if;
    end if;
  end if;
  return new;
end $$;
create trigger assets_before before insert or update on public.assets for each row execute function public.assets_before();

create function public.assets_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_collab(new.edition_id, null, new.id, 'asset_created', jsonb_build_object('name', new.name));
  elsif (new.name, new.description, new.category_id, new.tags, new.visibility, new.task_id)
        is distinct from (old.name, old.description, old.category_id, old.tags, old.visibility, old.task_id) then
    perform public.log_collab(new.edition_id, null, new.id, 'asset_edited',
      jsonb_strip_nulls(jsonb_build_object(
        'visibility', case when new.visibility is distinct from old.visibility then new.visibility end,
        'task', case when new.task_id is distinct from old.task_id then new.task_id end)));
  end if;
  return null;
end $$;
create trigger assets_after after insert or update on public.assets for each row execute function public.assets_after();

create function public.asset_versions_before() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.assets where id = new.asset_id for update;  -- serialise version numbers
  new.version := coalesce((select max(version) from public.asset_versions where asset_id = new.asset_id), 0) + 1;
  if new.submission_id is not null and not exists (
       select 1 from public.task_submissions s where s.id = new.submission_id and s.task_id = new.task_id) then
    raise exception 'The approval reference must be a submission of the associated task.' using errcode = 'P0001';
  end if;
  if new.task_id is not null and not public.can_view_task(new.task_id) then
    raise exception 'You can only reference tasks you can see.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger asset_versions_before before insert on public.asset_versions for each row execute function public.asset_versions_before();

create function public.asset_versions_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a public.assets; v_to uuid[];
begin
  select * into a from public.assets where id = new.asset_id;
  -- A new file is not what was approved: manual approvals drop back to draft (task-linked ones follow the task).
  update public.assets set
    current_version = new.version, file_kind = new.kind, file_name = new.file_name, mime_type = new.mime_type,
    storage_path = new.storage_path, url = new.url,
    status = case when new.version > 1 and task_id is null and status in ('approved', 'published') then 'draft' else status end,
    clearance = case when new.version > 1 and task_id is null and status in ('approved', 'published') and clearance in ('social', 'public')
                     then 'internal' else clearance end
  where id = new.asset_id;
  if new.version > 1 then
    perform public.log_collab(a.edition_id, null, a.id, 'version_added', jsonb_build_object('version', new.version, 'note', new.note));
    -- Tell the people who worked on earlier versions (once per version).
    select array_agg(distinct uploaded_by) || a.created_by into v_to from public.asset_versions where asset_id = a.id;
    perform public.notify_collab(v_to, 'asset_version', 'New version of ' || a.name, '/assets/' || a.id,
      'Version ' || new.version || coalesce(': ' || new.note, ''), null, 'asset-version:' || a.id || ':' || new.version);
  end if;
  return null;
end $$;
create trigger asset_versions_after after insert on public.asset_versions for each row execute function public.asset_versions_after();

create function public.asset_links_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_row public.asset_links;
begin
  v_row := case when tg_op = 'DELETE' then old else new end;
  if not exists (select 1 from public.assets where id = v_row.asset_id) then return null; end if;
  perform public.log_collab(v_row.edition_id, v_row.project_id, v_row.asset_id,
    case when tg_op = 'DELETE' then 'asset_unlinked' else 'asset_linked' end,
    jsonb_strip_nulls(jsonb_build_object('project', v_row.project_id, 'event', v_row.event_id, 'task', v_row.task_id, 'collection', v_row.collection_id)));
  return null;
end $$;
create trigger asset_links_after after insert or delete on public.asset_links for each row execute function public.asset_links_after();

-- The task workflow drives the review state of its assets (no second approval system).
create function public.tasks_sync_assets() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_status text := public.task_asset_status(new.status);
begin
  update public.assets set
    status = case when status = 'published' and v_status = 'approved' then 'published' else v_status end,
    clearance = case when v_status <> 'approved' and clearance in ('social', 'public') then 'internal' else clearance end
  where task_id = new.id and status <> 'archived'
    and status is distinct from case when status = 'published' and v_status = 'approved' then 'published' else v_status end;
  return null;
end $$;
create trigger tasks_sync_assets after update of status on public.tasks
  for each row when (new.status is distinct from old.status) execute function public.tasks_sync_assets();

-- ═════════════════════════ Storage ═════════════════════════
-- Private bucket; downloads go through signed URLs. Paths: <asset id>/<file> and projects/<project id>/<cover>.
-- 50 MB per file: raw/long video belongs on Drive (add it as a link version).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('assets', 'assets', false, 50 * 1024 * 1024,
   array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf',
         'video/mp4', 'video/webm', 'video/quicktime', 'audio/mpeg', 'audio/wav', 'application/zip']);

create function public.uuid_segment(p_name text, p_index int) returns uuid
language sql immutable set search_path = '' as $$
  select case when split_part(p_name, '/', p_index) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then split_part(p_name, '/', p_index)::uuid end
$$;

create policy "asset files read" on storage.objects for select to authenticated using (
  bucket_id = 'assets' and (
    (split_part(name, '/', 1) = 'projects' and public.can_view_project(public.uuid_segment(name, 2)))
    or public.can_view_asset(public.uuid_segment(name, 1))));
create policy "asset files insert" on storage.objects for insert to authenticated with check (
  bucket_id = 'assets' and (
    (split_part(name, '/', 1) = 'projects' and public.can_manage_project(public.uuid_segment(name, 2)))
    or public.can_edit_asset(public.uuid_segment(name, 1))));
-- Versions are never deleted by users: only project covers can be replaced, and Super Admin can clean up.
create policy "asset files delete" on storage.objects for delete to authenticated using (
  bucket_id = 'assets' and (
    (split_part(name, '/', 1) = 'projects' and public.can_manage_project(public.uuid_segment(name, 2)))
    or public.is_super_admin()));

-- ═════════════════════════ Grants ═════════════════════════
revoke execute on function public.log_collab(uuid, uuid, uuid, text, jsonb) from public, anon, authenticated;
revoke execute on function public.notify_collab(uuid[], text, text, text, text, uuid, text) from public, anon, authenticated;
revoke execute on function public.project_member_profiles(uuid) from public, anon, authenticated;
revoke execute on function public.project_mentionable(uuid, uuid[]) from public, anon, authenticated;
revoke execute on function public.projects_after_update() from public, anon, authenticated;
revoke execute on function public.project_committees_after() from public, anon, authenticated;
revoke execute on function public.project_members_check() from public, anon, authenticated;
revoke execute on function public.project_members_after() from public, anon, authenticated;
revoke execute on function public.project_links_after() from public, anon, authenticated;
revoke execute on function public.project_posts_after() from public, anon, authenticated;
revoke execute on function public.project_comments_check() from public, anon, authenticated;
revoke execute on function public.assets_before() from public, anon, authenticated;
revoke execute on function public.assets_after() from public, anon, authenticated;
revoke execute on function public.asset_versions_before() from public, anon, authenticated;
revoke execute on function public.asset_versions_after() from public, anon, authenticated;
revoke execute on function public.asset_links_after() from public, anon, authenticated;
revoke execute on function public.tasks_sync_assets() from public, anon, authenticated;
revoke execute on function public.project_role(uuid) from public, anon;
revoke execute on function public.can_view_project(uuid) from public, anon;
revoke execute on function public.can_manage_project(uuid) from public, anon;
revoke execute on function public.can_contribute_project(uuid) from public, anon;
revoke execute on function public.manages_project_committee(uuid, uuid) from public, anon;
revoke execute on function public.can_view_asset(uuid) from public, anon;
revoke execute on function public.can_edit_asset(uuid) from public, anon;
revoke execute on function public.curates_assets(uuid) from public, anon;
revoke execute on function public.create_project(uuid, text, text, date, date, public.task_priority, text) from public, anon;
revoke execute on function public.pin_project_post(uuid, boolean) from public, anon;
revoke execute on function public.project_task_summaries(uuid) from public, anon;
revoke execute on function public.project_progress(uuid) from public, anon;
revoke execute on function public.set_asset_status(uuid, text, text) from public, anon;

revoke insert, update on public.projects from authenticated;  -- created via create_project()
grant update (name, description, cover_path, starts_on, target_on, priority, status) on public.projects to authenticated;
revoke insert, update on public.project_committees from authenticated;
grant insert (project_id, committee_id, edition_id, status), update (status) on public.project_committees to authenticated;
revoke insert, update on public.project_members from authenticated;
grant insert (project_id, membership_id, committee_id, edition_id, role), update (role) on public.project_members to authenticated;
revoke insert, update on public.project_tasks from authenticated;
grant insert (project_id, task_id, edition_id) on public.project_tasks to authenticated;
revoke insert, update on public.project_events from authenticated;
grant insert (project_id, event_id, edition_id) on public.project_events to authenticated;
revoke insert, update on public.project_posts from authenticated;
grant insert (project_id, kind, body, links, mentions), update (body, links) on public.project_posts to authenticated;
revoke insert, update on public.project_comments from authenticated;
grant insert (post_id, project_id, body, mentions) on public.project_comments to authenticated;
revoke insert, update on public.asset_categories from authenticated;
grant insert (group_name, name, sort_order), update (group_name, name, sort_order, is_active) on public.asset_categories to authenticated;
revoke insert, update on public.asset_collections from authenticated;
grant insert (edition_id, name, description), update (name, description) on public.asset_collections to authenticated;
revoke insert, update on public.assets from authenticated;
grant insert (edition_id, committee_id, category_id, name, description, tags, visibility, task_id),
      update (name, description, category_id, tags, visibility, task_id) on public.assets to authenticated;
revoke insert, update, delete on public.asset_versions from authenticated;
grant insert (asset_id, kind, storage_path, url, file_name, mime_type, size_bytes, note, task_id, submission_id) on public.asset_versions to authenticated;
revoke insert, update on public.asset_links from authenticated;
grant insert (asset_id, edition_id, project_id, event_id, task_id, collection_id) on public.asset_links to authenticated;
revoke insert, update, delete on public.collab_activity from authenticated;

-- ═════════════════════════ RLS ═════════════════════════
alter table public.projects enable row level security;
alter table public.project_committees enable row level security;
alter table public.project_members enable row level security;
alter table public.project_tasks enable row level security;
alter table public.project_events enable row level security;
alter table public.project_posts enable row level security;
alter table public.project_comments enable row level security;
alter table public.asset_categories enable row level security;
alter table public.asset_collections enable row level security;
alter table public.assets enable row level security;
alter table public.asset_versions enable row level security;
alter table public.asset_links enable row level security;
alter table public.collab_activity enable row level security;

create policy "read" on public.projects for select to authenticated using (public.can_view_project(id));
create policy "update" on public.projects for update to authenticated
  using (public.can_manage_project(id)) with check (public.can_manage_project(id));
create policy "delete" on public.projects for delete to authenticated using (public.is_super_admin());

create policy "read" on public.project_committees for select to authenticated using (public.can_view_project(project_id));
create policy "invite" on public.project_committees for insert to authenticated
  with check (status = 'invited' and public.can_manage_project(project_id));
-- Only the invited committee's coordinators/heads accept.
create policy "accept" on public.project_committees for update to authenticated
  using (public.has_role_at_least(committee_id, 'coordinator', edition_id))
  with check (public.has_role_at_least(committee_id, 'coordinator', edition_id));
create policy "remove" on public.project_committees for delete to authenticated
  using (public.can_manage_project(project_id) or public.has_role_at_least(committee_id, 'coordinator', edition_id));

create policy "read" on public.project_members for select to authenticated using (public.can_view_project(project_id));
create policy "add" on public.project_members for insert to authenticated with check (
  public.can_manage_project(project_id)
  or (role <> 'owner' and public.manages_project_committee(project_id, committee_id)));
create policy "change role" on public.project_members for update to authenticated
  using (public.can_manage_project(project_id)) with check (public.can_manage_project(project_id));
create policy "remove" on public.project_members for delete to authenticated using (
  public.can_manage_project(project_id) or public.manages_project_committee(project_id, committee_id)
  or exists (select 1 from public.memberships m where m.id = membership_id and m.profile_id = (select auth.uid())));

create policy "read" on public.project_tasks for select to authenticated using (public.can_view_project(project_id));
create policy "link" on public.project_tasks for insert to authenticated
  with check (public.can_contribute_project(project_id) and public.can_view_task(task_id));
create policy "unlink" on public.project_tasks for delete to authenticated using (public.can_contribute_project(project_id));

create policy "read" on public.project_events for select to authenticated using (public.can_view_project(project_id));
create policy "link" on public.project_events for insert to authenticated
  with check (public.can_contribute_project(project_id) and public.is_edition_member(edition_id));
create policy "unlink" on public.project_events for delete to authenticated using (public.can_contribute_project(project_id));

create policy "read" on public.project_posts for select to authenticated using (public.can_view_project(project_id));
create policy "post" on public.project_posts for insert to authenticated with check (
  author_id = (select auth.uid()) and public.can_contribute_project(project_id)
  and (kind = 'update' or public.can_manage_project(project_id)));
create policy "edit own" on public.project_posts for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()) and public.can_view_project(project_id));
create policy "delete" on public.project_posts for delete to authenticated
  using (author_id = (select auth.uid()) or public.can_manage_project(project_id));

create policy "read" on public.project_comments for select to authenticated using (public.can_view_project(project_id));
create policy "comment" on public.project_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and public.can_view_project(project_id));
create policy "delete" on public.project_comments for delete to authenticated
  using (author_id = (select auth.uid()) or public.can_manage_project(project_id));

create policy "read" on public.asset_categories for select to authenticated using (true);
create policy "insert" on public.asset_categories for insert to authenticated with check (
  public.is_super_admin() or exists (select 1 from public.memberships where profile_id = (select auth.uid())
    and edition_id = public.active_edition_id() and status = 'active' and role = 'head'));
create policy "update" on public.asset_categories for update to authenticated using (
  public.is_super_admin() or exists (select 1 from public.memberships where profile_id = (select auth.uid())
    and edition_id = public.active_edition_id() and status = 'active' and role = 'head'));

create policy "read" on public.asset_collections for select to authenticated using (public.is_edition_member(edition_id));
create policy "insert" on public.asset_collections for insert to authenticated with check (
  public.is_super_admin() or exists (select 1 from public.memberships where profile_id = (select auth.uid())
    and edition_id = asset_collections.edition_id and status = 'active' and role >= 'coordinator'));
create policy "update" on public.asset_collections for update to authenticated using (
  public.is_super_admin() or created_by = (select auth.uid()));
create policy "delete" on public.asset_collections for delete to authenticated using (public.is_super_admin());

-- created_by is checked inline too: can_view_asset() can't see a row inserted by the same statement (insert … returning).
create policy "read" on public.assets for select to authenticated using (created_by = (select auth.uid()) or public.can_view_asset(id));
create policy "upload" on public.assets for insert to authenticated with check (
  created_by = (select auth.uid())
  and (public.is_super_admin() or public.my_role(committee_id, edition_id) is not null));
create policy "edit" on public.assets for update to authenticated
  using (public.can_edit_asset(id)) with check (public.can_edit_asset(id));
-- Hard delete: Super Admin, archived assets only; or the uploader abandoning an asset whose file never arrived.
create policy "delete" on public.assets for delete to authenticated using (
  (public.is_super_admin() and status = 'archived') or (created_by = (select auth.uid()) and current_version = 0));

create policy "read" on public.asset_versions for select to authenticated using (public.can_view_asset(asset_id));
create policy "add" on public.asset_versions for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and public.can_edit_asset(asset_id));

create policy "read" on public.asset_links for select to authenticated using (public.can_view_asset(asset_id));
create policy "link" on public.asset_links for insert to authenticated with check (
  public.can_edit_asset(asset_id) and public.is_edition_member(edition_id)
  and (project_id is null or public.can_contribute_project(project_id))
  and (task_id is null or public.can_view_task(task_id)));
create policy "unlink" on public.asset_links for delete to authenticated using (
  public.can_edit_asset(asset_id) or (project_id is not null and public.can_manage_project(project_id)));

create policy "read" on public.collab_activity for select to authenticated using (
  case when project_id is not null then public.can_view_project(project_id) else public.can_view_asset(asset_id) end);

-- ═════════════════════════ Default asset categories (admins add more) ═════════════════════════
insert into public.asset_categories (group_name, name, sort_order)
select g, n, o from (values
  ('Photography', 'Raw photographs', 1), ('Photography', 'Selected photographs', 2), ('Photography', 'Edited photographs', 3),
  ('Photography', 'Portraits', 4), ('Photography', 'Event photographs', 5), ('Photography', 'Candid photographs', 6),
  ('Videography', 'Raw footage', 11), ('Videography', 'Edited videos', 12), ('Videography', 'Cinematic footage', 13),
  ('Videography', 'Interviews', 14), ('Videography', 'Behind the scenes', 15), ('Videography', 'Aftermovies', 16),
  ('Digital', 'Event posters', 21), ('Digital', 'Social media creatives', 22), ('Digital', 'Instagram stories', 23),
  ('Digital', 'Templates', 24), ('Digital', 'Branding assets', 25), ('Digital', 'Illustrations', 26), ('Digital', 'Digital banners', 27),
  ('Social Media', 'Reels', 31), ('Social Media', 'Final exported videos', 32), ('Social Media', 'Content drafts', 33),
  ('Social Media', 'Promotional materials', 34), ('Social Media', 'Published creatives', 35)
) v(g, n, o);

-- Phase 0: core org model (editions, committees, people, memberships, teams, invites)
-- plus the permission helpers every later RLS policy builds on.

-- ───────────────────────── Types ─────────────────────────
-- Order matters: comparisons like role >= 'coordinator' rely on it.
create type public.member_role as enum ('member', 'team_leader', 'coordinator', 'head');

-- ───────────────────────── Tables ─────────────────────────
create table public.editions (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  year        int  not null unique,
  starts_on   date,
  ends_on     date,
  is_active   boolean not null default false,
  created_at  timestamptz not null default now()
);
-- At most one active edition.
create unique index editions_one_active on public.editions (is_active) where is_active;

create table public.committees (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name        text not null,
  short_name  text not null,
  color       text not null default '#71717A',
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

create table public.edition_committees (
  edition_id    uuid not null references public.editions (id) on delete cascade,
  committee_id  uuid not null references public.committees (id) on delete restrict,
  primary key (edition_id, committee_id)
);

create table public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  email          text not null unique,
  full_name      text,
  usn            text unique,
  department     text,
  year_of_study  smallint check (year_of_study between 1 and 5),
  section        text,
  avatar_url     text,
  links          jsonb not null default '{}'::jsonb,
  tshirt_size    text,
  is_super_admin boolean not null default false,
  onboarded_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- Contact & sensitive details live apart so RLS can be stricter than the directory.
create table public.profile_private (
  profile_id       uuid primary key references public.profiles (id) on delete cascade,
  phone            text,
  whatsapp         text,
  date_of_birth    date,
  dietary          text,
  emergency_name   text,
  emergency_phone  text,
  updated_at       timestamptz not null default now()
);

create table public.teams (
  id                  uuid primary key default gen_random_uuid(),
  edition_id          uuid not null,
  committee_id        uuid not null references public.committees (id),
  name                text not null,
  description         text,
  lead_membership_id  uuid,
  created_at          timestamptz not null default now(),
  foreign key (edition_id, committee_id) references public.edition_committees on delete cascade,
  unique (edition_id, committee_id, name),
  unique (id, edition_id, committee_id)
);

create table public.memberships (
  id            uuid primary key default gen_random_uuid(),
  profile_id    uuid not null references public.profiles (id) on delete cascade,
  edition_id    uuid not null,
  committee_id  uuid not null references public.committees (id),
  role          public.member_role not null default 'member',
  team_id       uuid,
  status        text not null default 'active' check (status in ('active', 'inactive')),
  joined_on     date not null default current_date,
  created_at    timestamptz not null default now(),
  unique (profile_id, edition_id, committee_id),
  foreign key (edition_id, committee_id) references public.edition_committees on delete cascade,
  -- Team must belong to the same edition + committee as the membership.
  foreign key (team_id, edition_id, committee_id)
    references public.teams (id, edition_id, committee_id) on delete set null (team_id)
);

alter table public.teams
  add foreign key (lead_membership_id) references public.memberships (id) on delete set null;

create table public.invites (
  id            uuid primary key default gen_random_uuid(),
  email         text not null check (email = lower(email)),
  edition_id    uuid not null,
  committee_id  uuid not null references public.committees (id),
  role          public.member_role not null default 'member',
  team_id       uuid,
  invited_by    uuid references public.profiles (id) on delete set null,
  expires_at    timestamptz not null default now() + interval '14 days',
  accepted_at   timestamptz,
  created_at    timestamptz not null default now(),
  foreign key (edition_id, committee_id) references public.edition_committees on delete cascade,
  foreign key (team_id, edition_id, committee_id)
    references public.teams (id, edition_id, committee_id) on delete set null (team_id)
);
create unique index invites_one_pending
  on public.invites (email, edition_id, committee_id) where accepted_at is null;

create index memberships_edition_committee on public.memberships (edition_id, committee_id);
create index memberships_team on public.memberships (team_id);
create index invites_email on public.invites (email) where accepted_at is null;

-- ───────────────────────── Permission helpers ─────────────────────────
-- security definer so policies can read memberships without recursing into their own RLS.
create function public.active_edition_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.editions where is_active
$$;

create function public.is_super_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_super_admin from public.profiles where id = auth.uid()), false)
$$;

create function public.my_role(p_committee uuid, p_edition uuid default null)
returns public.member_role
language sql stable security definer set search_path = '' as $$
  select role from public.memberships
  where profile_id = auth.uid()
    and committee_id = p_committee
    and edition_id = coalesce(p_edition, public.active_edition_id())
    and status = 'active'
$$;

create function public.has_role_at_least(
  p_committee uuid, p_role public.member_role, p_edition uuid default null
) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_super_admin()
      or coalesce(public.my_role(p_committee, p_edition) >= p_role, false)
$$;

-- Active member of the given edition (any committee).
create function public.is_edition_member(p_edition uuid default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_super_admin() or exists (
    select 1 from public.memberships
    where profile_id = auth.uid()
      and edition_id = coalesce(p_edition, public.active_edition_id())
      and status = 'active'
  )
$$;

create function public.leads_team(p_team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.teams t
    join public.memberships m on m.id = t.lead_membership_id
    where t.id = p_team and m.profile_id = auth.uid() and m.status = 'active'
  )
$$;

-- Who may grant a role in a committee:
-- super admin → any; head → below head; coordinator → member only.
create function public.can_grant_role(p_committee uuid, p_role public.member_role, p_edition uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_super_admin()
      or (public.my_role(p_committee, p_edition) = 'head' and p_role < 'head')
      or (public.my_role(p_committee, p_edition) = 'coordinator' and p_role = 'member')
$$;

-- Heads/coordinators may see private details of people in their committees.
create function public.can_see_private(p_profile uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_profile = auth.uid() or public.is_super_admin() or exists (
    select 1 from public.memberships target
    where target.profile_id = p_profile
      and target.edition_id = public.active_edition_id()
      and public.my_role(target.committee_id) >= 'coordinator'
  )
$$;
-- shortcut: team leaders and teammates can't see phone numbers yet (matrix says they should); widen in Phase 1 with the directory.

-- ───────────────────────── Triggers ─────────────────────────
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger profile_private_updated_at before update on public.profile_private
  for each row execute function public.set_updated_at();

-- Every auth user gets a profile.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  );
  insert into public.profile_private (profile_id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Turns the caller's pending, unexpired invites into memberships. Called after sign-in.
create function public.accept_my_invites() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(auth.jwt() ->> 'email');
  v_count int;
begin
  if auth.uid() is null or v_email is null then return 0; end if;

  with pending as (
    update public.invites i set accepted_at = now()
    where i.email = v_email and i.accepted_at is null and i.expires_at > now()
    returning i.edition_id, i.committee_id, i.role, i.team_id
  )
  insert into public.memberships (profile_id, edition_id, committee_id, role, team_id)
  select auth.uid(), edition_id, committee_id, role, team_id from pending
  on conflict (profile_id, edition_id, committee_id)
    do update set role = excluded.role, team_id = excluded.team_id, status = 'active';

  get diagnostics v_count = row_count;
  return v_count;
end $$;

revoke execute on function public.accept_my_invites() from public, anon;
grant execute on function public.accept_my_invites() to authenticated;

-- ───────────────────────── Column privileges ─────────────────────────
-- Users may edit their own profile, but never email, id or is_super_admin.
revoke insert, update on public.profiles from anon, authenticated;
grant update (full_name, usn, department, year_of_study, section, avatar_url, links, tshirt_size, onboarded_at)
  on public.profiles to authenticated;

-- ───────────────────────── RLS ─────────────────────────
alter table public.editions           enable row level security;
alter table public.committees         enable row level security;
alter table public.edition_committees enable row level security;
alter table public.profiles           enable row level security;
alter table public.profile_private    enable row level security;
alter table public.teams              enable row level security;
alter table public.memberships        enable row level security;
alter table public.invites            enable row level security;

-- Reference data: readable by any signed-in user, writable by super admin.
create policy "read" on public.editions for select to authenticated using (true);
create policy "insert" on public.editions for insert to authenticated with check (public.is_super_admin());
create policy "update" on public.editions for update to authenticated using (public.is_super_admin()) with check (public.is_super_admin());
create policy "delete" on public.editions for delete to authenticated using (public.is_super_admin());

create policy "read" on public.committees for select to authenticated using (true);
create policy "insert" on public.committees for insert to authenticated with check (public.is_super_admin());
create policy "update" on public.committees for update to authenticated using (public.is_super_admin()) with check (public.is_super_admin());
create policy "delete" on public.committees for delete to authenticated using (public.is_super_admin());

create policy "read" on public.edition_committees for select to authenticated using (true);
create policy "insert" on public.edition_committees for insert to authenticated with check (public.is_super_admin());
create policy "update" on public.edition_committees for update to authenticated using (public.is_super_admin()) with check (public.is_super_admin());
create policy "delete" on public.edition_committees for delete to authenticated using (public.is_super_admin());

-- Directory: visible to members of the active edition (and to yourself).
create policy "read" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_edition_member());
create policy "update self" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "read" on public.profile_private for select to authenticated
  using (public.can_see_private(profile_id));
create policy "update self" on public.profile_private for update to authenticated
  using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));

-- Teams: members of that edition read; coordinators+ of the committee write.
create policy "read" on public.teams for select to authenticated
  using (public.is_edition_member(edition_id));
create policy "insert" on public.teams for insert to authenticated with check (public.has_role_at_least(committee_id, 'coordinator', edition_id));
create policy "update" on public.teams for update to authenticated using (public.has_role_at_least(committee_id, 'coordinator', edition_id)) with check (public.has_role_at_least(committee_id, 'coordinator', edition_id));
create policy "delete" on public.teams for delete to authenticated using (public.has_role_at_least(committee_id, 'coordinator', edition_id));

-- Memberships: visible within the edition; role changes follow can_grant_role on both old and new row.
create policy "read" on public.memberships for select to authenticated
  using (profile_id = (select auth.uid()) or public.is_edition_member(edition_id));
create policy "insert" on public.memberships for insert to authenticated
  with check (public.can_grant_role(committee_id, role, edition_id));
create policy "update" on public.memberships for update to authenticated
  using (public.can_grant_role(committee_id, role, edition_id))
  with check (public.can_grant_role(committee_id, role, edition_id));
create policy "delete" on public.memberships for delete to authenticated
  using (public.can_grant_role(committee_id, role, edition_id));

-- Invites: managed by whoever could grant that role.
create policy "read" on public.invites for select to authenticated
  using (public.has_role_at_least(committee_id, 'coordinator', edition_id));
create policy "insert" on public.invites for insert to authenticated
  with check (public.can_grant_role(committee_id, role, edition_id) and invited_by = (select auth.uid()));
create policy "delete" on public.invites for delete to authenticated
  using (public.can_grant_role(committee_id, role, edition_id));

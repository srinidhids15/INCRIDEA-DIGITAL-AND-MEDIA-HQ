-- Phase 4: Availability & scheduling (ARCHITECTURE §11).
-- Three layers: unavailability blocks (default = available), fest-day shifts with member preferences that
-- coordinators/heads confirm, and a one-tap live duty status. Everything is scoped to an edition.

-- ───────── permissions (§3: view others = coordinator+/head/admin all, team leader own committee, member own team) ─────────
create function public.can_view_availability(p_profile uuid, p_edition uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_profile = auth.uid() or public.is_super_admin() or exists (
    select 1 from public.memberships me
    join public.memberships them on them.edition_id = me.edition_id and them.profile_id = p_profile
    where me.profile_id = auth.uid() and me.edition_id = p_edition and me.status = 'active'
      and (me.role >= 'coordinator' or (me.role = 'team_leader' and them.committee_id = me.committee_id))
  ) or exists (
    select 1 from public.team_members a
    join public.memberships ma on ma.id = a.membership_id
    join public.team_members b on b.team_id = a.team_id
    join public.memberships mb on mb.id = b.membership_id
    where ma.profile_id = auth.uid() and ma.status = 'active' and a.edition_id = p_edition and mb.profile_id = p_profile
  )
$$;

-- Mark availability / duty status: yourself, or a coordinator+ of one of the person's committees, or their team leader.
create function public.can_manage_availability(p_profile uuid, p_edition uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_edition_member(p_edition) and (p_profile = auth.uid() or public.is_super_admin() or exists (
    select 1 from public.memberships them
    where them.profile_id = p_profile and them.edition_id = p_edition and them.status = 'active'
      and (public.has_role_at_least(them.committee_id, 'coordinator', p_edition)
           or exists (select 1 from public.team_members tm where tm.membership_id = them.id and public.leads_team(tm.team_id)))
  ))
$$;

-- Shift signups are keyed by membership: who it belongs to, and whether the caller may see it.
create function public.is_own_membership(p_membership uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships where id = p_membership and profile_id = auth.uid())
$$;
create function public.can_view_signup(p_membership uuid, p_edition uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.can_view_availability((select profile_id from public.memberships where id = p_membership), p_edition)
$$;

-- ───────── 1. unavailability blocks ─────────
create table public.unavailability (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  edition_id  uuid not null references public.editions (id) on delete cascade,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  reason      text not null default 'other' check (reason in ('exam', 'class', 'travel', 'other')),
  note        text check (char_length(note) <= 200),
  created_by  uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  check (ends_at > starts_at and ends_at - starts_at <= interval '62 days')
);
create index unavailability_profile on public.unavailability (profile_id, starts_at, ends_at);
create index unavailability_edition on public.unavailability (edition_id, starts_at);
create index unavailability_created_by on public.unavailability (created_by);

-- ───────── 2. fest-day shifts ─────────
create table public.shifts (
  id            uuid primary key default gen_random_uuid(),
  edition_id    uuid not null,
  committee_id  uuid not null,
  label         text not null check (char_length(label) between 1 and 80),
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  capacity      int check (capacity between 1 and 200),  -- null = no limit
  created_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  check (ends_at > starts_at and ends_at - starts_at <= interval '24 hours'),
  unique (id, edition_id, committee_id),
  foreign key (edition_id, committee_id) references public.edition_committees on delete cascade
);
create index shifts_scope on public.shifts (edition_id, committee_id, starts_at);
create index shifts_committee on public.shifts (committee_id);
create index shifts_created_by on public.shifts (created_by);

create table public.shift_signups (
  shift_id      uuid not null,
  membership_id uuid not null,
  edition_id    uuid not null,
  committee_id  uuid not null,
  status        text not null default 'preferred' check (status in ('preferred', 'confirmed')),
  confirmed_by  uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  primary key (shift_id, membership_id),
  foreign key (shift_id, edition_id, committee_id) references public.shifts (id, edition_id, committee_id) on delete cascade,
  foreign key (membership_id, edition_id, committee_id)
    references public.memberships (id, edition_id, committee_id) on delete cascade
);
create index shift_signups_membership on public.shift_signups (membership_id, edition_id, committee_id);
create index shift_signups_shift_scope on public.shift_signups (shift_id, edition_id, committee_id);
create index shift_signups_confirmed_by on public.shift_signups (confirmed_by);

-- Only active members sign up; confirming respects capacity and stamps who confirmed.
create function public.shift_signups_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_cap int;
begin
  if tg_op = 'INSERT' and not exists (select 1 from public.memberships where id = new.membership_id and status = 'active') then
    raise exception 'Only active members can sign up for shifts.' using errcode = 'P0001';
  end if;
  if new.status = 'confirmed' and (tg_op = 'INSERT' or old.status <> 'confirmed') then
    select capacity into v_cap from public.shifts where id = new.shift_id for update;
    if v_cap is not null and (select count(*) from public.shift_signups
                              where shift_id = new.shift_id and status = 'confirmed') >= v_cap then
      raise exception 'This shift is full (% confirmed).', v_cap using errcode = 'P0001';
    end if;
    new.confirmed_by := auth.uid();
  elsif new.status = 'preferred' then
    new.confirmed_by := null;
  end if;
  return new;
end $$;
create trigger shift_signups_check before insert or update on public.shift_signups
  for each row execute function public.shift_signups_check();

-- ───────── 3. live duty status (fest days) ─────────
create table public.duty_status (
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  edition_id  uuid not null references public.editions (id) on delete cascade,
  status      text not null check (status in ('on_duty', 'break', 'off_duty')),
  venue       text check (char_length(venue) <= 120),
  updated_at  timestamptz not null default now(),
  primary key (profile_id, edition_id)
);
create index duty_status_edition on public.duty_status (edition_id);
create trigger duty_status_updated_at before update on public.duty_status
  for each row execute function public.set_updated_at();

-- ───────── grants ─────────
revoke execute on function public.shift_signups_check() from public, anon, authenticated;
revoke execute on function public.can_view_availability(uuid, uuid) from public, anon;
revoke execute on function public.can_manage_availability(uuid, uuid) from public, anon;
revoke execute on function public.is_own_membership(uuid) from public, anon;
revoke execute on function public.can_view_signup(uuid, uuid) from public, anon;

revoke insert, update on public.unavailability from authenticated;
grant insert (profile_id, edition_id, starts_at, ends_at, reason, note) on public.unavailability to authenticated;
grant update (starts_at, ends_at, reason, note) on public.unavailability to authenticated;
revoke insert, update on public.shifts from authenticated;
grant insert (edition_id, committee_id, label, starts_at, ends_at, capacity) on public.shifts to authenticated;
grant update (label, starts_at, ends_at, capacity) on public.shifts to authenticated;
revoke insert, update on public.shift_signups from authenticated;
grant insert (shift_id, membership_id, edition_id, committee_id, status) on public.shift_signups to authenticated;
grant update (status) on public.shift_signups to authenticated;
revoke insert, update on public.duty_status from authenticated;
grant insert (profile_id, edition_id, status, venue) on public.duty_status to authenticated;
grant update (status, venue) on public.duty_status to authenticated;

-- ───────── RLS ─────────
alter table public.unavailability enable row level security;
alter table public.shifts enable row level security;
alter table public.shift_signups enable row level security;
alter table public.duty_status enable row level security;

create policy "read" on public.unavailability for select to authenticated
  using (public.can_view_availability(profile_id, edition_id));
create policy "insert" on public.unavailability for insert to authenticated
  with check (public.can_manage_availability(profile_id, edition_id));
create policy "update" on public.unavailability for update to authenticated
  using (public.can_manage_availability(profile_id, edition_id)) with check (public.can_manage_availability(profile_id, edition_id));
create policy "delete" on public.unavailability for delete to authenticated
  using (public.can_manage_availability(profile_id, edition_id));

-- Shifts: the whole edition sees what's published; that committee's coordinators/heads publish.
create policy "read" on public.shifts for select to authenticated using (public.is_edition_member(edition_id));
create policy "insert" on public.shifts for insert to authenticated with check (public.can_manage_coverage(committee_id, edition_id));
create policy "update" on public.shifts for update to authenticated
  using (public.can_manage_coverage(committee_id, edition_id)) with check (public.can_manage_coverage(committee_id, edition_id));
create policy "delete" on public.shifts for delete to authenticated using (public.can_manage_coverage(committee_id, edition_id));

-- Signups: members state a preference for themselves; only coordinators/heads confirm (or add someone directly).
create policy "read" on public.shift_signups for select to authenticated
  using (public.can_view_signup(membership_id, edition_id));
create policy "insert" on public.shift_signups for insert to authenticated with check (
  public.can_manage_coverage(committee_id, edition_id)
  or (status = 'preferred' and public.is_own_membership(membership_id) and public.is_edition_member(edition_id)));
create policy "update" on public.shift_signups for update to authenticated
  using (public.can_manage_coverage(committee_id, edition_id)) with check (public.can_manage_coverage(committee_id, edition_id));
create policy "delete" on public.shift_signups for delete to authenticated using (
  public.can_manage_coverage(committee_id, edition_id)
  or (status = 'preferred' and public.is_own_membership(membership_id)));

create policy "read" on public.duty_status for select to authenticated
  using (public.can_view_availability(profile_id, edition_id));
create policy "insert" on public.duty_status for insert to authenticated
  with check (public.can_manage_availability(profile_id, edition_id));
create policy "update" on public.duty_status for update to authenticated
  using (public.can_manage_availability(profile_id, edition_id)) with check (public.can_manage_availability(profile_id, edition_id));

-- Phase 1: People. Builds on the core migration; forward-only.
-- Adds: profile intro/preferences, multi-team membership, invite lifecycle, skills taxonomy,
-- member skills, equipment, portfolio, avatar/portfolio storage, and their RLS.

-- ───────────────────────── Helpers ─────────────────────────
-- A profile is visible to you if it's yours, you're super admin, or it belongs to someone in the
-- active edition while you're an active member of it. Replaces the looser "any member sees any profile".
create function public.profile_visible(p_profile uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_profile = auth.uid() or public.is_super_admin() or (
    public.is_edition_member() and exists (
      select 1 from public.memberships m
      where m.profile_id = p_profile and m.edition_id = public.active_edition_id()
    )
  )
$$;

-- Heads (any committee, active edition) and super admins curate the shared skills taxonomy.
create function public.can_manage_skills() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_super_admin() or exists (
    select 1 from public.memberships
    where profile_id = auth.uid() and edition_id = public.active_edition_id()
      and status = 'active' and role = 'head'
  )
$$;

-- ───────────────────────── Profiles ─────────────────────────
alter table public.profiles
  add column bio text check (char_length(bio) <= 500),
  add column work_preferences text[] not null default '{}';
grant update (bio, work_preferences) on public.profiles to authenticated;

drop policy "read" on public.profiles;
create policy "read" on public.profiles for select to authenticated
  using (public.profile_visible(id));

-- ───────────────────────── Teams: active flag, same-committee lead, many-to-many members ─────────────────────────
alter table public.teams add column is_active boolean not null default true;

alter table public.memberships
  add constraint memberships_id_edition_committee_key unique (id, edition_id, committee_id);

-- The lead must be a membership in the same edition + committee as the team.
alter table public.teams drop constraint teams_lead_membership_id_fkey;
alter table public.teams add constraint teams_lead_membership_fkey
  foreign key (lead_membership_id, edition_id, committee_id)
  references public.memberships (id, edition_id, committee_id) on delete set null (lead_membership_id);

create table public.team_members (
  team_id        uuid not null,
  membership_id  uuid not null,
  edition_id     uuid not null,
  committee_id   uuid not null,
  added_at       timestamptz not null default now(),
  primary key (team_id, membership_id),
  foreign key (team_id, edition_id, committee_id)
    references public.teams (id, edition_id, committee_id) on delete cascade,
  foreign key (membership_id, edition_id, committee_id)
    references public.memberships (id, edition_id, committee_id) on delete cascade
);
create index team_members_membership on public.team_members (membership_id);

-- Move single-team assignments into the join table, then drop the old column (one source of truth).
insert into public.team_members (team_id, membership_id, edition_id, committee_id)
select team_id, id, edition_id, committee_id from public.memberships where team_id is not null;
alter table public.memberships drop column team_id;

-- A team's lead is always one of its members.
create function public.team_lead_is_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.lead_membership_id is not null then
    insert into public.team_members (team_id, membership_id, edition_id, committee_id)
    values (new.id, new.lead_membership_id, new.edition_id, new.committee_id)
    on conflict do nothing;
  end if;
  return new;
end $$;
create trigger teams_lead_is_member after insert or update of lead_membership_id on public.teams
  for each row execute function public.team_lead_is_member();

alter table public.team_members enable row level security;
create policy "read" on public.team_members for select to authenticated
  using (public.is_edition_member(edition_id));
-- Coordinators+ manage any team in their committee; a team leader manages their own team's roster.
create policy "insert" on public.team_members for insert to authenticated
  with check (public.has_role_at_least(committee_id, 'coordinator', edition_id) or public.leads_team(team_id));
create policy "delete" on public.team_members for delete to authenticated
  using (public.has_role_at_least(committee_id, 'coordinator', edition_id) or public.leads_team(team_id));

-- ───────────────────────── Invites: revoke / resend / name ─────────────────────────
alter table public.invites
  add column full_name     text check (char_length(full_name) <= 120),
  add column revoked_at    timestamptz,
  add column revoked_by    uuid references public.profiles (id) on delete set null,
  add column last_sent_at  timestamptz,
  add column send_count    int not null default 0;

drop index public.invites_one_pending;
drop index public.invites_email;
create unique index invites_one_open on public.invites (email, edition_id, committee_id)
  where accepted_at is null and revoked_at is null;
create index invites_email_open on public.invites (email)
  where accepted_at is null and revoked_at is null;

-- Resend/revoke: only lifecycle columns, only on not-yet-accepted invites, by someone who could grant that role.
revoke update on public.invites from authenticated;
grant update (full_name, team_id, expires_at, revoked_at, revoked_by, last_sent_at, send_count)
  on public.invites to authenticated;
create policy "update" on public.invites for update to authenticated
  using (accepted_at is null and public.can_grant_role(committee_id, role, edition_id))
  with check (public.can_grant_role(committee_id, role, edition_id));

-- Accept: skip revoked/expired; never demote an active member; join the invited team; fill in the name.
create or replace function public.accept_my_invites() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_email text := lower(auth.jwt() ->> 'email');
  v_inv   record;
  v_mid   uuid;
  v_count int := 0;
begin
  if v_uid is null or v_email is null then return 0; end if;

  for v_inv in
    update public.invites i set accepted_at = now()
    where i.email = v_email and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
    returning i.edition_id, i.committee_id, i.role, i.team_id, i.full_name
  loop
    insert into public.memberships as m (profile_id, edition_id, committee_id, role)
    values (v_uid, v_inv.edition_id, v_inv.committee_id, v_inv.role)
    on conflict (profile_id, edition_id, committee_id) do update
      set role = case when m.status = 'inactive' then excluded.role else greatest(m.role, excluded.role) end,
          status = 'active'
    returning id into v_mid;

    if v_inv.team_id is not null then
      insert into public.team_members (team_id, membership_id, edition_id, committee_id)
      values (v_inv.team_id, v_mid, v_inv.edition_id, v_inv.committee_id)
      on conflict do nothing;
    end if;

    if v_inv.full_name is not null then
      update public.profiles set full_name = v_inv.full_name
      where id = v_uid and coalesce(full_name, '') = '';
    end if;

    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- ───────────────────────── Skills taxonomy ─────────────────────────
create type public.skill_kind as enum ('skill', 'software');

create table public.skill_categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 60),
  kind        public.skill_kind not null,
  sort_order  int not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (kind, name)
);

create table public.skills (
  id           uuid primary key default gen_random_uuid(),
  category_id  uuid not null references public.skill_categories (id) on delete restrict,
  name         text not null check (char_length(name) between 1 and 80),
  aliases      text[] not null default '{}',
  is_active    boolean not null default true,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);
-- One row per skill/tool across the whole app: "Adobe Premiere Pro" is shared by SMC and Media.
create unique index skills_name_unique on public.skills (lower(name));
create index skills_category on public.skills (category_id);

create table public.skill_committees (
  skill_id      uuid not null references public.skills (id) on delete cascade,
  committee_id  uuid not null references public.committees (id) on delete cascade,
  primary key (skill_id, committee_id)
);
create index skill_committees_committee on public.skill_committees (committee_id);

-- Per person, not per edition: skills carry over to the next Incridea.
create table public.member_skills (
  profile_id       uuid not null references public.profiles (id) on delete cascade,
  skill_id         uuid not null references public.skills (id) on delete restrict,
  proficiency      smallint check (proficiency between 1 and 4),  -- 1 beginner · 2 intermediate · 3 advanced · 4 expert
  is_learning      boolean not null default false,
  wants_to_learn   boolean not null default false,
  available        boolean not null default true,                 -- available for assignments using this skill
  is_preferred     boolean not null default false,
  verified_by      uuid references public.profiles (id) on delete set null,
  verified_at      timestamptz,
  updated_at       timestamptz not null default now(),
  primary key (profile_id, skill_id),
  -- "Interested in learning" is the only way to list a skill without a level.
  check (proficiency is not null or wants_to_learn)
);
create index member_skills_skill on public.member_skills (skill_id, proficiency);

create trigger member_skills_updated_at before update on public.member_skills
  for each row execute function public.set_updated_at();

-- Changing your own level clears a verification someone else gave.
create function public.member_skills_reset_verification() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.proficiency is distinct from old.proficiency then
    new.verified_by := null;
    new.verified_at := null;
  end if;
  return new;
end $$;
create trigger member_skills_reset_verification before update on public.member_skills
  for each row execute function public.member_skills_reset_verification();

-- Members write their own rows but never the verification columns.
revoke insert, update on public.member_skills from authenticated;
grant insert (profile_id, skill_id, proficiency, is_learning, wants_to_learn, available, is_preferred)
  on public.member_skills to authenticated;
grant update (proficiency, is_learning, wants_to_learn, available, is_preferred)
  on public.member_skills to authenticated;

-- Who may mark someone's skill as verified: coordinators+ of their committee, or the leader of a team they're in.
create function public.can_verify_skills(p_profile uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_profile <> auth.uid() and (
    public.is_super_admin()
    or exists (
      select 1 from public.memberships target
      where target.profile_id = p_profile and target.edition_id = public.active_edition_id()
        and target.status = 'active' and public.my_role(target.committee_id) >= 'coordinator'
    )
    or exists (
      select 1 from public.team_members tm
      join public.memberships target on target.id = tm.membership_id
      where target.profile_id = p_profile and target.edition_id = public.active_edition_id()
        and public.leads_team(tm.team_id)
    )
  )
$$;

create function public.set_skill_verified(p_profile uuid, p_skill uuid, p_verified boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_verify_skills(p_profile) then
    raise exception 'not allowed to verify this member''s skills' using errcode = '42501';
  end if;
  update public.member_skills
  set verified_by = case when p_verified then auth.uid() end,
      verified_at = case when p_verified then now() end
  where profile_id = p_profile and skill_id = p_skill;
end $$;
revoke execute on function public.set_skill_verified(uuid, uuid, boolean) from public, anon;
grant execute on function public.set_skill_verified(uuid, uuid, boolean) to authenticated;

create table public.skill_suggestions (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 1 and 80),
  kind          public.skill_kind not null,
  category_id   uuid references public.skill_categories (id) on delete set null,
  committee_id  uuid references public.committees (id) on delete set null,
  note          text check (char_length(note) <= 300),
  suggested_by  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by   uuid references public.profiles (id) on delete set null,
  reviewed_at   timestamptz,
  skill_id      uuid references public.skills (id) on delete set null,
  created_at    timestamptz not null default now()
);
create unique index skill_suggestions_one_pending on public.skill_suggestions (lower(name)) where status = 'pending';

-- ───────────────────────── Equipment & portfolio ─────────────────────────
-- Declared equipment only. Actual event allocation comes with the Events phase.
create table public.member_equipment (
  id            uuid primary key default gen_random_uuid(),
  profile_id    uuid not null references public.profiles (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 120),
  category      text not null check (category in (
                  'dslr', 'mirrorless', 'video_camera', 'lens', 'gimbal', 'tripod',
                  'microphone', 'lighting', 'drone', 'laptop', 'other')),
  ownership     text not null default 'owned' check (ownership in ('owned', 'borrowed')),
  availability  text not null default 'available' check (availability in ('available', 'limited', 'unavailable')),
  notes         text check (char_length(notes) <= 300),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index member_equipment_profile on public.member_equipment (profile_id);
create index member_equipment_category on public.member_equipment (category) where availability <> 'unavailable';
create trigger member_equipment_updated_at before update on public.member_equipment
  for each row execute function public.set_updated_at();

create table public.portfolio_items (
  id            uuid primary key default gen_random_uuid(),
  profile_id    uuid not null references public.profiles (id) on delete cascade,
  kind          text not null check (kind in ('link', 'image')),
  platform      text not null default 'other' check (platform in (
                  'website', 'linkedin', 'instagram', 'behance', 'dribbble', 'youtube', 'drive', 'github', 'other')),
  url           text check (url ~ '^https?://' and char_length(url) <= 500),
  storage_path  text,
  title         text check (char_length(title) <= 120),
  created_at    timestamptz not null default now(),
  check (
    (kind = 'link' and url is not null and storage_path is null)
    or (kind = 'image' and storage_path is not null and url is null
        and storage_path like profile_id::text || '/%')
  )
);
create index portfolio_items_profile on public.portfolio_items (profile_id);

-- Keep uploads bounded: at most 6 sample images per person.
create function public.portfolio_image_limit() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.kind = 'image' and (
    select count(*) from public.portfolio_items where profile_id = new.profile_id and kind = 'image'
  ) >= 6 then
    raise exception 'portfolio image limit reached (6)' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger portfolio_image_limit before insert on public.portfolio_items
  for each row execute function public.portfolio_image_limit();

-- ───────────────────────── RLS for new tables ─────────────────────────
alter table public.skill_categories  enable row level security;
alter table public.skills            enable row level security;
alter table public.skill_committees  enable row level security;
alter table public.member_skills     enable row level security;
alter table public.skill_suggestions enable row level security;
alter table public.member_equipment  enable row level security;
alter table public.portfolio_items   enable row level security;

-- Taxonomy: any signed-in user reads (needed during onboarding); heads + super admin curate.
create policy "read" on public.skill_categories for select to authenticated using (true);
create policy "insert" on public.skill_categories for insert to authenticated with check (public.can_manage_skills());
create policy "update" on public.skill_categories for update to authenticated using (public.can_manage_skills()) with check (public.can_manage_skills());
create policy "delete" on public.skill_categories for delete to authenticated using (public.is_super_admin());

create policy "read" on public.skills for select to authenticated using (true);
create policy "insert" on public.skills for insert to authenticated with check (public.can_manage_skills());
create policy "update" on public.skills for update to authenticated using (public.can_manage_skills()) with check (public.can_manage_skills());
create policy "delete" on public.skills for delete to authenticated using (public.is_super_admin());

create policy "read" on public.skill_committees for select to authenticated using (true);
create policy "insert" on public.skill_committees for insert to authenticated with check (public.can_manage_skills());
create policy "delete" on public.skill_committees for delete to authenticated using (public.can_manage_skills());

-- Member skills / equipment / portfolio: visible like the profile, written only by the owner.
create policy "read" on public.member_skills for select to authenticated using (public.profile_visible(profile_id));
create policy "insert" on public.member_skills for insert to authenticated with check (profile_id = (select auth.uid()));
create policy "update" on public.member_skills for update to authenticated
  using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));
create policy "delete" on public.member_skills for delete to authenticated using (profile_id = (select auth.uid()));

create policy "read" on public.member_equipment for select to authenticated using (public.profile_visible(profile_id));
create policy "insert" on public.member_equipment for insert to authenticated with check (profile_id = (select auth.uid()));
create policy "update" on public.member_equipment for update to authenticated
  using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));
create policy "delete" on public.member_equipment for delete to authenticated using (profile_id = (select auth.uid()));

create policy "read" on public.portfolio_items for select to authenticated using (public.profile_visible(profile_id));
create policy "insert" on public.portfolio_items for insert to authenticated with check (profile_id = (select auth.uid()));
create policy "delete" on public.portfolio_items for delete to authenticated using (profile_id = (select auth.uid()));

-- Suggestions: members propose, curators review.
create policy "read" on public.skill_suggestions for select to authenticated
  using (suggested_by = (select auth.uid()) or public.can_manage_skills());
create policy "insert" on public.skill_suggestions for insert to authenticated
  with check (public.is_edition_member() and suggested_by = (select auth.uid()) and status = 'pending');
create policy "update" on public.skill_suggestions for update to authenticated
  using (public.can_manage_skills()) with check (public.can_manage_skills());

-- ───────────────────────── Storage: avatars & portfolio images ─────────────────────────
-- Public-read buckets (URLs are unguessable but not secret: don't upload anything private).
-- Each user writes only inside their own folder: <user id>/<file>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars',   'avatars',   true, 2 * 1024 * 1024, array['image/jpeg', 'image/png', 'image/webp']),
  ('portfolio', 'portfolio', true, 5 * 1024 * 1024, array['image/jpeg', 'image/png', 'image/webp']);

create policy "own folder read" on storage.objects for select to authenticated
  using (bucket_id in ('avatars', 'portfolio') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own folder insert" on storage.objects for insert to authenticated
  with check (bucket_id in ('avatars', 'portfolio') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own folder update" on storage.objects for update to authenticated
  using (bucket_id in ('avatars', 'portfolio') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own folder delete" on storage.objects for delete to authenticated
  using (bucket_id in ('avatars', 'portfolio') and (storage.foldername(name))[1] = (select auth.uid())::text);

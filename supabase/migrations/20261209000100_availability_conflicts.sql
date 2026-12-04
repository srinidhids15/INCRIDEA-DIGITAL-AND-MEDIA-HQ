-- Phase 4: availability feeds clash detection (ARCHITECTURE §9.3 b). A duty inside someone's unavailability
-- block is a hard clash like an overlapping duty: refused unless a coordinator+ gives an override reason.

create or replace function public.duty_conflicts(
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
  union all
  -- Phase 4: the person said they're away. Only the reason is exposed, never the note, and only to people
  -- allowed to see their availability (everyone who can assign them can).
  select 'unavailable', u.id,
         'Unavailable: ' || case u.reason when 'exam' then 'exams' when 'class' then 'class' when 'travel' then 'travelling' else 'busy' end,
         u.starts_at, u.ends_at, null
  from person p
  join public.unavailability u on u.profile_id = p.profile_id and u.edition_id = p.edition_id
  where u.starts_at < p_to and p_from < u.ends_at
    and public.can_view_availability(p.profile_id, p.edition_id)
$$;

create or replace function public.event_assignments_check() returns trigger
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
  where kind in ('duty_overlap', 'venue_clash', 'unavailable') limit 1;
  if found then
    if new.override_reason is null then
      raise exception 'Schedule conflict: % (% – %). Give an override reason to assign anyway.',
        case when v_clash.kind = 'unavailable' then v_clash.title else 'already on "' || v_clash.title || '"' end,
        public.ist_label(v_clash.starts_at),
        case when v_clash.kind = 'unavailable' then public.ist_label(v_clash.ends_at) else to_char(v_clash.ends_at at time zone 'Asia/Kolkata', 'FMHH12:MI am') end
        using errcode = 'P0001';
    end if;
    if not public.can_manage_coverage(new.committee_id, new.edition_id) then
      raise exception 'Only coordinators and heads can override a schedule conflict.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

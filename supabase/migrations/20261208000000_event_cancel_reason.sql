-- Stood-down duties carry the event's cancellation reason, so members see why in their notification.
create or replace function public.events_after_write() returns trigger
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
      update public.event_assignments set status = 'cancelled', cancelled_reason = left('Event cancelled: ' || coalesce(new.cancelled_reason, 'no reason given'), 300)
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

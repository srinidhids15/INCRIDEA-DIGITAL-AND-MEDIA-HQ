-- Invite-only sign-up hook (before_user_created). Rolls back at the end.

begin;

create function pg_temp.gate(p_email text) returns jsonb language sql as $$
  select public.hook_before_user_created(jsonb_build_object('user', jsonb_build_object('email', p_email))) $$;

select pg_temp.ok('uninvited email is refused', pg_temp.gate('stranger@example.com') ? 'error');
select pg_temp.ok('refusal is HTTP 403', (pg_temp.gate('stranger@example.com') -> 'error' ->> 'http_code') = '403');

insert into public.invites (email, edition_id, committee_id)
select 'newbie@example.com', public.active_edition_id(), id from public.committees where slug = 'media';
select pg_temp.ok('invited email is admitted', pg_temp.gate('NewBie@example.com') = '{}'::jsonb);

update public.invites set expires_at = now() - interval '1 day' where email = 'newbie@example.com';
select pg_temp.ok('expired invite is refused', pg_temp.gate('newbie@example.com') ? 'error');

update public.invites set expires_at = now() + interval '1 day', accepted_at = now() where email = 'newbie@example.com';
select pg_temp.ok('accepted invite does not admit a second sign-up', pg_temp.gate('newbie@example.com') ? 'error');

update public.profiles set is_super_admin = false;
select pg_temp.ok('bootstrap: anyone may sign up until a Super Admin exists', pg_temp.gate('stranger@example.com') = '{}'::jsonb);

select pg_temp.act_as('nikhil.bhat@example.com');
select pg_temp.refused('signed-in users cannot call the hook',
  $$select public.hook_before_user_created('{"user":{"email":"x@example.com"}}')$$);

rollback;

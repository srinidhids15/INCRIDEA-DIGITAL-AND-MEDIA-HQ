-- Invite-only sign-up, enforced by Supabase Auth (before_user_created hook).
-- Invitees are created through magic-link sign-up, so "disable sign-ups" would block them; this hook
-- instead admits only emails with a live invite. Until a Super Admin exists, anyone may sign up so the
-- first operator can be bootstrapped (they still get no data until promoted via SQL).
create function public.hook_before_user_created(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_email text := lower(event -> 'user' ->> 'email');
begin
  if not exists (select 1 from public.profiles where is_super_admin)
     or exists (select 1 from public.invites i
                where i.email = v_email and i.accepted_at is null and i.expires_at > now()) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403, 'message', 'This workspace is invite-only. Ask a committee head for an invite.'));
end $$;

revoke execute on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;

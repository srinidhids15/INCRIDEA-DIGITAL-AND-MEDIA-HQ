-- RLS self-check for the core migration. Runs in one transaction and rolls back, so it leaves no data.
-- Run all RLS tests: supabase/tests/run.sh (on a freshly reset local DB)
-- Every check prints PASS; any failure raises and aborts.

begin;

-- Fixtures: six users (profiles are created by the auth trigger).
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@test.dev',   '{"full_name":"Admin"}',   'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'head@test.dev',    '{"full_name":"SMC Head"}','authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000c', 'coord@test.dev',   '{"full_name":"SMC Coord"}','authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000d', 'member@test.dev',  '{"full_name":"SMC Member"}','authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000e', 'media@test.dev',   '{"full_name":"Media Member"}','authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000f', 'outsider@test.dev','{"full_name":"Outsider"}', 'authenticated', 'authenticated');

update public.profiles set is_super_admin = true where email = 'admin@test.dev';
update public.profile_private set phone = '9000000000' where profile_id::text like '00000000-0000-0000-0000-00000000000%';
select set_config('test.total_private', (select count(*) from public.profile_private)::text, true);

insert into public.memberships (profile_id, edition_id, committee_id, role)
select p.id, public.active_edition_id(), c.id, r.role::public.member_role
from (values ('head@test.dev','smc','head'), ('coord@test.dev','smc','coordinator'),
             ('member@test.dev','smc','member'), ('media@test.dev','media','member')) r(email, slug, role)
join public.profiles p on p.email = r.email
join public.committees c on c.slug = r.slug;

do $$ begin raise notice '--- anonymous'; end $$;
set local role anon;
select pg_temp.ok('anon sees no profiles', (select count(*) from public.profiles) = 0);
select pg_temp.ok('anon sees no editions', (select count(*) from public.editions) = 0);

do $$ begin raise notice '--- outsider (signed in, no membership)'; end $$;
select pg_temp.act_as('outsider@test.dev');
select pg_temp.ok('outsider sees only own profile', (select count(*) from public.profiles) = 1);
select pg_temp.ok('outsider sees no memberships', (select count(*) from public.memberships) = 0);
select pg_temp.ok('outsider sees no private details but own', (select count(*) from public.profile_private) = 1);
select pg_temp.ok('outsider can read committees list', (select count(*) from public.committees) = 3);

do $$ begin raise notice '--- member'; end $$;
select pg_temp.act_as('member@test.dev');
select pg_temp.ok('member sees the 4 test members with a membership', (select count(*) from public.profiles where email like '%@test.dev') = 4);
select pg_temp.ok('member cannot see people outside the edition (outsider, admin)',
  not exists (select 1 from public.profiles where email in ('outsider@test.dev', 'admin@test.dev')));
select pg_temp.ok('member sees only own phone', (select count(*) from public.profile_private) = 1);
select pg_temp.ok('member can edit own name',
  pg_temp.affected($q$update public.profiles set full_name = 'Renamed' where email = 'member@test.dev'$q$) = 1);
select pg_temp.refused('member cannot make self super admin',
  $q$update public.profiles set is_super_admin = true where email = 'member@test.dev'$q$);
select pg_temp.refused('member cannot change own email',
  $q$update public.profiles set email = 'x@test.dev' where email = 'member@test.dev'$q$);
select pg_temp.refused('member cannot edit someone else',
  $q$update public.profiles set full_name = 'Hacked' where email = 'head@test.dev'$q$);
select pg_temp.refused('member cannot promote self',
  $q$update public.memberships set role = 'head' where profile_id = auth.uid()$q$);
select pg_temp.refused('member cannot add members',
  $q$insert into public.memberships (profile_id, edition_id, committee_id)
     select id, public.active_edition_id(), (select id from public.committees where slug='smc')
     from public.profiles where email = 'outsider@test.dev'$q$);
select pg_temp.refused('member cannot create editions',
  $q$insert into public.editions (name, year) values ('Hack', 2099)$q$);

do $$ begin raise notice '--- coordinator (SMC)'; end $$;
select pg_temp.act_as('coord@test.dev');
select pg_temp.ok('coordinator sees phones of SMC test people + self',
  (select count(*) from public.profile_private pp join public.profiles p on p.id = pp.profile_id where p.email like '%@test.dev') = 3);
select pg_temp.ok('coordinator cannot see Media member phone',
  not exists (select 1 from public.profile_private pp join public.profiles p on p.id = pp.profile_id where p.email = 'media@test.dev'));
select pg_temp.ok('coordinator can invite a member to SMC',
  pg_temp.affected($q$insert into public.invites (email, edition_id, committee_id, role, invited_by)
     values ('outsider@test.dev', public.active_edition_id(), (select id from public.committees where slug='smc'), 'member', auth.uid())
    $q$) = 1);
select pg_temp.refused('coordinator cannot invite a team leader',
  $q$insert into public.invites (email, edition_id, committee_id, role, invited_by)
     values ('x@test.dev', public.active_edition_id(), (select id from public.committees where slug='smc'), 'team_leader', auth.uid())$q$);
select pg_temp.refused('coordinator cannot invite into Media',
  $q$insert into public.invites (email, edition_id, committee_id, role, invited_by)
     values ('x@test.dev', public.active_edition_id(), (select id from public.committees where slug='media'), 'member', auth.uid())$q$);
select pg_temp.refused('coordinator cannot forge invited_by',
  $q$insert into public.invites (email, edition_id, committee_id, role, invited_by)
     values ('y@test.dev', public.active_edition_id(), (select id from public.committees where slug='smc'), 'member',
             (select id from public.profiles where email='head@test.dev'))$q$);
select pg_temp.refused('coordinator cannot demote the head',
  $q$update public.memberships set role = 'member' where profile_id = (select id from public.profiles where email='head@test.dev')$q$);
select pg_temp.ok('coordinator can create a team',
  pg_temp.affected($q$insert into public.teams (edition_id, committee_id, name)
     values (public.active_edition_id(), (select id from public.committees where slug='smc'), 'Reels')$q$) = 1);
select pg_temp.refused('coordinator cannot create a Media team',
  $q$insert into public.teams (edition_id, committee_id, name)
     values (public.active_edition_id(), (select id from public.committees where slug='media'), 'Photo')$q$);

do $$ begin raise notice '--- head (SMC)'; end $$;
select pg_temp.act_as('head@test.dev');
select pg_temp.ok('head can promote member to coordinator',
  pg_temp.affected($q$update public.memberships set role = 'coordinator'
     where profile_id = (select id from public.profiles where email='member@test.dev')$q$) = 1);
select pg_temp.refused('head cannot appoint another head',
  $q$update public.memberships set role = 'head' where profile_id = (select id from public.profiles where email='coord@test.dev')$q$);
select pg_temp.refused('head cannot change Media memberships',
  $q$update public.memberships set role = 'team_leader' where profile_id = (select id from public.profiles where email='media@test.dev')$q$);

do $$ begin raise notice '--- invite acceptance'; end $$;
select pg_temp.act_as('outsider@test.dev');
select pg_temp.ok('outsider accepts pending invite', public.accept_my_invites() = 1);
select pg_temp.ok('outsider is now an SMC member',
  public.my_role((select id from public.committees where slug='smc')) = 'member');
select pg_temp.ok('invite cannot be accepted twice', public.accept_my_invites() = 0);

do $$ begin raise notice '--- super admin'; end $$;
select pg_temp.act_as('admin@test.dev');
select pg_temp.ok('admin sees every private record', (select count(*) from public.profile_private) = current_setting('test.total_private')::int);
select pg_temp.ok('admin can appoint a head',
  pg_temp.affected($q$update public.memberships set role = 'head'
     where profile_id = (select id from public.profiles where email='media@test.dev')$q$) = 1);

do $$ begin raise notice '--- data integrity'; end $$;
reset role;
select pg_temp.refused('second active edition rejected', $q$insert into public.editions (name, year, is_active) values ('X', 2030, true)$q$);

rollback;

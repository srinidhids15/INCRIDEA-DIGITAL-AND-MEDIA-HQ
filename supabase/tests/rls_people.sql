-- RLS self-check for Phase 1 (People). Uses the fictional seed users; rolls back at the end.
-- Run via supabase/tests/run.sh on a freshly reset local DB.

begin;

-- Fixture: someone who signed in but was never invited.
insert into auth.users (id, email, raw_user_meta_data, aud, role)
values ('00000000-0000-0000-0000-0000000000f1', 'stranger@test.dev', '{"full_name":"Stranger"}', 'authenticated', 'authenticated');

-- Expected directory size: everyone with a membership in the active edition.
select set_config('test.edition_people',
  (select count(distinct profile_id) from public.memberships where edition_id = public.active_edition_id())::text, true);

create function pg_temp.sid(p_name text) returns uuid language sql as $$ select id from public.skills where name = p_name $$;
create function pg_temp.mid(p_email text, p_committee text) returns uuid language sql as $$
  select m.id from public.memberships m join public.profiles p on p.id = m.profile_id join public.committees c on c.id = m.committee_id
  where p.email = p_email and c.slug = p_committee and m.edition_id = public.active_edition_id()
$$;
create function pg_temp.tid(p_name text) returns uuid language sql as $$ select id from public.teams where name = p_name $$;

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- anonymous'; end $$;
set local role anon;
select pg_temp.ok('anon sees no skills taxonomy', (select count(*) from public.skills) = 0);
select pg_temp.ok('anon sees no member skills', (select count(*) from public.member_skills) = 0);
select pg_temp.ok('anon sees no equipment', (select count(*) from public.member_equipment) = 0);
select pg_temp.ok('anon sees no portfolio', (select count(*) from public.portfolio_items) = 0);
select pg_temp.ok('anon sees no team rosters', (select count(*) from public.team_members) = 0);

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- uninvited user'; end $$;
select pg_temp.act_as('stranger@test.dev');
select pg_temp.ok('uninvited can read the taxonomy (for onboarding)', (select count(*) from public.skills) > 50);
select pg_temp.ok('uninvited sees only own profile', (select count(*) from public.profiles) = 1);
select pg_temp.ok('uninvited sees nobody''s skills', (select count(*) from public.member_skills) = 0);
select pg_temp.ok('uninvited sees no equipment or portfolio',
  (select count(*) from public.member_equipment) + (select count(*) from public.portfolio_items) = 0);
select pg_temp.ok('uninvited sees no team rosters', (select count(*) from public.team_members) = 0);
select pg_temp.refused('uninvited cannot suggest skills',
  $q$insert into public.skill_suggestions (name, kind) values ('Stranger skill', 'skill')$q$);
select pg_temp.refused('uninvited cannot add themselves to a team',
  $q$insert into public.team_members (team_id, membership_id, edition_id, committee_id)
     select t.id, pg_temp.mid('nikhil.bhat@example.com','smc'), t.edition_id, t.committee_id from public.teams t where t.name = 'Content Team'$q$);

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- inactive member (Tanvi, SMC)'; end $$;
select pg_temp.act_as('tanvi.shenoy@example.com');
select pg_temp.ok('inactive member loses directory access', (select count(*) from public.profiles) = 1);

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- member (Nikhil, SMC, Reel Editing Team)'; end $$;
select pg_temp.act_as('nikhil.bhat@example.com');
select pg_temp.ok('member sees the whole edition directory',
  (select count(*) from public.profiles) = current_setting('test.edition_people')::int);
select pg_temp.ok('member cannot see uninvited people',
  not exists (select 1 from public.profiles where email = 'stranger@test.dev'));
select pg_temp.ok('member reads others'' skills', exists (select 1 from public.member_skills where profile_id <> auth.uid()));
select pg_temp.ok('member reads others'' equipment and portfolio',
  exists (select 1 from public.member_equipment) and exists (select 1 from public.portfolio_items));
select pg_temp.ok('member still sees only own phone', (select count(*) from public.profile_private) = 1);
select pg_temp.ok('member can edit own intro',
  pg_temp.affected($q$update public.profiles set bio = 'Reels!' where id = auth.uid()$q$) = 1);
select pg_temp.ok('member can add a skill',
  pg_temp.affected($q$insert into public.member_skills (profile_id, skill_id, proficiency) values (auth.uid(), pg_temp.sid('Hook writing'), 2)$q$) = 1);
select pg_temp.ok('member can change own proficiency',
  pg_temp.affected($q$update public.member_skills set proficiency = 3, is_preferred = true where profile_id = auth.uid() and skill_id = pg_temp.sid('Hook writing')$q$) = 1);
select pg_temp.ok('member can list a skill they only want to learn',
  pg_temp.affected($q$insert into public.member_skills (profile_id, skill_id, wants_to_learn) values (auth.uid(), pg_temp.sid('Colour grading'), true)$q$) = 1);
select pg_temp.refused('a skill without level must be marked "wants to learn"',
  $q$insert into public.member_skills (profile_id, skill_id) values (auth.uid(), pg_temp.sid('Sound design'))$q$);
select pg_temp.refused('member cannot self-verify a skill (column)',
  $q$update public.member_skills set verified_by = auth.uid(), verified_at = now() where profile_id = auth.uid()$q$);
select pg_temp.refused('member cannot self-verify a skill (function)',
  $q$select public.set_skill_verified(auth.uid(), pg_temp.sid('Hook writing'), true)$q$);
select pg_temp.refused('member cannot verify a teammate',
  $q$select public.set_skill_verified((select id from public.profiles where email='meera.pai@example.com'), pg_temp.sid('Reel editing'), true)$q$);
select pg_temp.refused('member cannot add skills to someone else',
  $q$insert into public.member_skills (profile_id, skill_id, proficiency) select id, pg_temp.sid('Hook writing'), 4 from public.profiles where email = 'meera.pai@example.com'$q$);
select pg_temp.refused('member cannot change someone else''s level',
  $q$update public.member_skills set proficiency = 1 where profile_id = (select id from public.profiles where email='meera.pai@example.com')$q$);
select pg_temp.refused('member cannot delete someone else''s skills',
  $q$delete from public.member_skills where profile_id = (select id from public.profiles where email='meera.pai@example.com')$q$);
select pg_temp.refused('member cannot add to the taxonomy',
  $q$insert into public.skills (category_id, name) select id, 'Pottery' from public.skill_categories limit 1$q$);
select pg_temp.refused('member cannot rename a skill',
  $q$update public.skills set name = 'Renamed' where name = 'CapCut'$q$);
select pg_temp.ok('member can suggest a new skill',
  pg_temp.affected($q$insert into public.skill_suggestions (name, kind, note) values ('Stop-motion animation', 'skill', 'for teasers')$q$) = 1);
select pg_temp.refused('member cannot approve suggestions',
  $q$update public.skill_suggestions set status = 'approved' where name = 'Stop-motion animation'$q$);
select pg_temp.ok('member can declare equipment',
  pg_temp.affected($q$insert into public.member_equipment (profile_id, name, category) values (auth.uid(), 'Phone gimbal', 'gimbal')$q$) = 1);
select pg_temp.refused('member cannot edit someone else''s equipment',
  $q$update public.member_equipment set availability = 'unavailable' where profile_id <> auth.uid()$q$);
select pg_temp.ok('member can add a portfolio link',
  pg_temp.affected($q$insert into public.portfolio_items (profile_id, kind, platform, url) values (auth.uid(), 'link', 'instagram', 'https://instagram.example.com/nikhil')$q$) = 1);
select pg_temp.refused('portfolio image must live in own storage folder',
  $q$insert into public.portfolio_items (profile_id, kind, storage_path) values (auth.uid(), 'image', 'someone-else/x.png')$q$);
select pg_temp.refused('portfolio links must be http(s)',
  $q$insert into public.portfolio_items (profile_id, kind, url) values (auth.uid(), 'link', 'javascript:alert(1)')$q$);
select pg_temp.refused('member cannot join a team on their own',
  $q$insert into public.team_members (team_id, membership_id, edition_id, committee_id)
     select t.id, pg_temp.mid('nikhil.bhat@example.com','smc'), t.edition_id, t.committee_id from public.teams t where t.name = 'Content Team'$q$);
select pg_temp.refused('member cannot rename a team',
  $q$update public.teams set name = 'Hacked' where name = 'Reel Editing Team'$q$);
select pg_temp.ok('member cannot see invitations', (select count(*) from public.invites) = 0);
select pg_temp.refused('member cannot deactivate anyone',
  $q$update public.memberships set status = 'inactive' where id = pg_temp.mid('arjun.nayak@example.com','smc')$q$);
select pg_temp.ok('member can upload to own storage folder',
  pg_temp.affected($q$insert into storage.objects (bucket_id, name, owner_id) values ('avatars', auth.uid()::text || '/me.png', auth.uid()::text)$q$) = 1);
select pg_temp.refused('member cannot upload into someone else''s folder',
  $q$insert into storage.objects (bucket_id, name, owner_id) values ('avatars', (select id::text from public.profiles where email='meera.pai@example.com') || '/x.png', auth.uid()::text)$q$);

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- team leader (Meera, leads SMC Reel Editing Team)'; end $$;
select pg_temp.act_as('meera.pai@example.com');
select pg_temp.ok('team leader can add a committee member to own team',
  pg_temp.affected($q$insert into public.team_members (team_id, membership_id, edition_id, committee_id)
     select t.id, pg_temp.mid('diya.hegde@example.com','smc'), t.edition_id, t.committee_id from public.teams t where t.name = 'Reel Editing Team'$q$) = 1);
select pg_temp.ok('team leader can remove someone from own team',
  pg_temp.affected($q$delete from public.team_members where team_id = pg_temp.tid('Reel Editing Team') and membership_id = pg_temp.mid('arjun.nayak@example.com','smc')$q$) = 1);
select pg_temp.refused('team leader cannot change another team',
  $q$insert into public.team_members (team_id, membership_id, edition_id, committee_id)
     select t.id, pg_temp.mid('nikhil.bhat@example.com','smc'), t.edition_id, t.committee_id from public.teams t where t.name = 'Content Team'$q$);
select pg_temp.refused('team leader cannot add a Media member to an SMC team',
  $q$insert into public.team_members (team_id, membership_id, edition_id, committee_id)
     select t.id, pg_temp.mid('pooja.mallya@example.com','media'), t.edition_id, t.committee_id from public.teams t where t.name = 'Reel Editing Team'$q$);
select public.set_skill_verified((select id from public.profiles where email='nikhil.bhat@example.com'), pg_temp.sid('CapCut'), true);
select pg_temp.ok('team leader can verify a team member''s skill',
  exists (select 1 from public.member_skills ms join public.profiles p on p.id = ms.profile_id
              where p.email = 'nikhil.bhat@example.com' and ms.skill_id = pg_temp.sid('CapCut') and ms.verified_by = auth.uid()));
select pg_temp.refused('team leader cannot verify someone outside their team',
  $q$select public.set_skill_verified((select id from public.profiles where email='sneha.kulkarni@example.com'), pg_temp.sid('Hook writing'), true)$q$);
select pg_temp.refused('team leader cannot create teams',
  $q$insert into public.teams (edition_id, committee_id, name) values (public.active_edition_id(), (select id from public.committees where slug='smc'), 'Meera''s team')$q$);
select pg_temp.refused('team leader cannot invite',
  $q$insert into public.invites (email, edition_id, committee_id, role, invited_by)
     values ('tl.invite@example.com', public.active_edition_id(), (select id from public.committees where slug='smc'), 'member', auth.uid())$q$);
select pg_temp.refused('team leader cannot change roles',
  $q$update public.memberships set role = 'team_leader' where id = pg_temp.mid('nikhil.bhat@example.com','smc')$q$);
select pg_temp.ok('team leader cannot see teammates'' phones',
  (select count(*) from public.profile_private) = 1);

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- coordinator (Karthik, SMC)'; end $$;
select pg_temp.act_as('karthik.shetty@example.com');
select pg_temp.ok('coordinator can create a team',
  pg_temp.affected($q$insert into public.teams (edition_id, committee_id, name) values (public.active_edition_id(), (select id from public.committees where slug='smc'), 'Live Updates Team')$q$) = 1);
select pg_temp.ok('coordinator can rename and deactivate a team',
  pg_temp.affected($q$update public.teams set name = 'Live Desk', is_active = false where name = 'Live Updates Team'$q$) = 1);
select pg_temp.ok('coordinator can add any SMC member to any SMC team',
  pg_temp.affected($q$insert into public.team_members (team_id, membership_id, edition_id, committee_id)
     select t.id, pg_temp.mid('nikhil.bhat@example.com','smc'), t.edition_id, t.committee_id from public.teams t where t.name = 'Content Team'$q$) = 1);
select pg_temp.refused('coordinator cannot edit Media teams',
  $q$update public.teams set name = 'Hacked' where name = 'Photography Team'$q$);
select public.set_skill_verified((select id from public.profiles where email='sneha.kulkarni@example.com'), pg_temp.sid('Caption writing'), true);
select pg_temp.ok('coordinator can verify an SMC member''s skill', true);
select pg_temp.refused('coordinator cannot verify a Media member',
  $q$select public.set_skill_verified((select id from public.profiles where email='pooja.mallya@example.com'), pg_temp.sid('Event photography'), true)$q$);
select pg_temp.ok('coordinator sees SMC invitations only',
  exists (select 1 from public.invites where email = 'priya.new@example.com')
  and not exists (select 1 from public.invites where email = 'sameer.new@example.com'));
select pg_temp.ok('coordinator can resend an SMC invite',
  pg_temp.affected($q$update public.invites set expires_at = now() + interval '14 days', last_sent_at = now(), send_count = send_count + 1 where email = 'priya.new@example.com'$q$) = 1);
select pg_temp.refused('coordinator cannot upgrade an invite''s role',
  $q$update public.invites set role = 'head' where email = 'priya.new@example.com'$q$);
select pg_temp.refused('coordinator cannot revoke a Media invite',
  $q$update public.invites set revoked_at = now() where email = 'sameer.new@example.com'$q$);
select pg_temp.refused('duplicate open invite is rejected',
  $q$insert into public.invites (email, edition_id, committee_id, role, invited_by)
     values ('priya.new@example.com', public.active_edition_id(), (select id from public.committees where slug='smc'), 'member', auth.uid())$q$);
select pg_temp.ok('coordinator can deactivate an SMC member',
  pg_temp.affected($q$update public.memberships set status = 'inactive' where id = pg_temp.mid('arjun.nayak@example.com','smc')$q$) = 1);
select pg_temp.refused('coordinator cannot deactivate a team leader',
  $q$update public.memberships set status = 'inactive' where id = pg_temp.mid('meera.pai@example.com','smc')$q$);
select pg_temp.refused('coordinator cannot curate the taxonomy',
  $q$insert into public.skills (category_id, name) select id, 'Pottery' from public.skill_categories limit 1$q$);
select pg_temp.ok('coordinator can invite into an SMC team (for the duplicate-safe accept test)',
  pg_temp.affected($q$insert into public.invites (email, edition_id, committee_id, role, invited_by)
     values ('ananya.rao@example.com', public.active_edition_id(), (select id from public.committees where slug='smc'), 'member', auth.uid())$q$) = 1);

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- committee head (Ananya, SMC)'; end $$;
select pg_temp.act_as('ananya.rao@example.com');
select pg_temp.ok('head can add a skill to the taxonomy',
  pg_temp.affected($q$insert into public.skills (category_id, name, aliases) select id, 'Stop-motion animation', '{stop motion}' from public.skill_categories where name = 'Content creation'$q$) = 1);
select pg_temp.ok('head can link a skill to a committee',
  pg_temp.affected($q$insert into public.skill_committees (skill_id, committee_id) select pg_temp.sid('Stop-motion animation'), id from public.committees where slug = 'smc'$q$) = 1);
select pg_temp.ok('head can approve a suggestion',
  pg_temp.affected($q$update public.skill_suggestions set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(), skill_id = pg_temp.sid('Stop-motion animation') where name = 'Stop-motion animation'$q$) = 1);
select pg_temp.ok('head can rename and deactivate a skill',
  pg_temp.affected($q$update public.skills set name = 'Stop motion', is_active = false where name = 'Stop-motion animation'$q$) = 1);
select pg_temp.refused('duplicate skill names are rejected (case-insensitive)',
  $q$insert into public.skills (category_id, name) select id, 'adobe premiere pro' from public.skill_categories where name = 'Video & audio'$q$);
select pg_temp.refused('head cannot hard-delete skills',
  $q$delete from public.skills where name = 'Stop motion'$q$);
select pg_temp.ok('head can make a member a team leader',
  pg_temp.affected($q$update public.memberships set role = 'team_leader' where id = pg_temp.mid('diya.hegde@example.com','smc')$q$) = 1);
select pg_temp.ok('head can set a team lead',
  pg_temp.affected($q$update public.teams set lead_membership_id = pg_temp.mid('diya.hegde@example.com','smc') where name = 'Social Media Operations Team'$q$) = 1);
select pg_temp.ok('…who is auto-added to the roster',
  exists (select 1 from public.team_members where team_id = pg_temp.tid('Social Media Operations Team') and membership_id = pg_temp.mid('diya.hegde@example.com','smc')));
select pg_temp.refused('team lead must belong to the same committee',
  $q$update public.teams set lead_membership_id = pg_temp.mid('diya.hegde@example.com','digital') where name = 'Content Team'$q$);
select pg_temp.ok('head can deactivate a coordinator',
  pg_temp.affected($q$update public.memberships set status = 'inactive' where id = pg_temp.mid('karthik.shetty@example.com','smc')$q$) = 1);
select pg_temp.refused('head cannot touch Media memberships',
  $q$update public.memberships set status = 'inactive' where id = pg_temp.mid('pooja.mallya@example.com','media')$q$);
select pg_temp.ok('head sees SMC member phones', exists (
  select 1 from public.profile_private pp join public.profiles p on p.id = pp.profile_id where p.email = 'nikhil.bhat@example.com'));
select pg_temp.ok('head cannot see Media member phones', not exists (
  select 1 from public.profile_private pp join public.profiles p on p.id = pp.profile_id where p.email = 'pooja.mallya@example.com'));
select pg_temp.ok('head accepts a lower-role invite', public.accept_my_invites() = 1);
select pg_temp.ok('…and is still head (never demoted)', public.my_role((select id from public.committees where slug='smc')) = 'head');

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- invitation acceptance'; end $$;
reset role;
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000f2', 'priya.new@example.com',    '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000f3', 'old.invite@example.com',   '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000f4', 'changed.mind@example.com', '{}', 'authenticated', 'authenticated');
select pg_temp.act_as('priya.new@example.com');
select pg_temp.ok('valid invite is accepted', public.accept_my_invites() = 1);
select pg_temp.ok('accepted member gets the SMC member role', public.my_role((select id from public.committees where slug='smc')) = 'member');
select pg_temp.ok('accepted member joins the invited team',
  exists (select 1 from public.team_members where team_id = pg_temp.tid('Content Team') and membership_id = pg_temp.mid('priya.new@example.com','smc')));
select pg_temp.ok('name from the invite fills the empty profile name',
  (select full_name from public.profiles where id = auth.uid()) = 'Priya Fernandes');
select pg_temp.ok('accepting again creates nothing new', public.accept_my_invites() = 0);
select pg_temp.ok('exactly one membership exists',
  (select count(*) from public.memberships where profile_id = auth.uid()) = 1);
select pg_temp.act_as('old.invite@example.com');
select pg_temp.ok('expired invite is not accepted', public.accept_my_invites() = 0);
select pg_temp.act_as('changed.mind@example.com');
select pg_temp.ok('revoked invite is not accepted', public.accept_my_invites() = 0);

-- ─────────────────────────────────────────────
do $$ begin raise notice '--- super admin'; end $$;
select pg_temp.act_as('admin@example.com');
select pg_temp.ok('super admin sees every invitation', (select count(*) from public.invites) >= 5);
select pg_temp.ok('super admin can curate categories',
  pg_temp.affected($q$insert into public.skill_categories (name, kind) values ('Live production', 'skill')$q$) = 1);
select pg_temp.ok('super admin can hard-delete an unused skill',
  pg_temp.affected($q$delete from public.skills where name = 'Stop motion'$q$) = 1);
select pg_temp.refused('skills in use cannot be deleted (deactivate instead)',
  $q$delete from public.skills where name = 'CapCut'$q$);
select public.set_skill_verified((select id from public.profiles where email='pooja.mallya@example.com'), pg_temp.sid('Event photography'), true);
select pg_temp.ok('super admin can verify anyone', true);
select pg_temp.act_as('pooja.mallya@example.com');
select pg_temp.ok('owner changes a verified level',
  pg_temp.affected($q$update public.member_skills set proficiency = 4 where profile_id = auth.uid() and skill_id = pg_temp.sid('Event photography')$q$) = 1);
select pg_temp.ok('…which clears the verification',
  (select verified_by is null from public.member_skills where profile_id = auth.uid() and skill_id = pg_temp.sid('Event photography')));

do $$ begin raise notice '--- data integrity'; end $$;
reset role;
select pg_temp.refused('more than 6 portfolio images rejected', $q$
  insert into public.portfolio_items (profile_id, kind, storage_path)
  select p.id, 'image', p.id::text || '/img' || g || '.png' from public.profiles p, generate_series(1, 7) g where p.email = 'kavya.acharya@example.com'$q$);

rollback;

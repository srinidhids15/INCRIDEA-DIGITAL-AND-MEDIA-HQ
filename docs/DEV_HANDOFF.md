# Dev handoff — INCREDIA DIGITAL AND MEDIA HQ

Read this first in every new session (after `CLAUDE.md`). Last updated: 2026-12-07, production-readiness pass after Phase 6 (planned roadmap complete). Deployment steps: [PRODUCTION_RUNBOOK.md](PRODUCTION_RUNBOOK.md).

## Project status
| Phase | Status |
|---|---|
| 0 — Foundations | ✅ Completed |
| 1 — People Management | ✅ Completed |
| 2 — Task Management | ✅ Completed |
| 3 — Event Management & Coverage | ✅ Completed |
| 4 — Availability & Scheduling | ✅ Completed |
| 5 — Collaboration & Asset Library | ✅ Completed |
| 6 — Operations, Analytics & Fest-Day Command Center | ✅ Completed |

## Tech stack
Next.js 16.5 (App Router, Cache Components, React Compiler, Turbopack), React 19, TypeScript, Tailwind CSS v4, shadcn/ui on Base UI, lucide-react, sonner, next-themes. Supabase: Postgres 17, Auth (magic link), Storage, `pg_cron`; `@supabase/ssr` clients typed from `src/lib/database.types.ts`. Tests: Node's built-in test runner (unit) and SQL RLS scripts (`supabase/tests/`).

## Implemented modules
- **Foundations (P0):** editions, committees, memberships, invites, magic-link auth, invite-only access, app shell and sidebar, official logo, light/dark theme.
- **People (P1):** directory with smart skill search; profiles (skills/software with 1–4 levels and verification, equipment, portfolio, private phone); onboarding; invitations (pending/accepted/expired/revoked); teams (multi-team, leaders); committee pages; Skills Library; role dashboards.
- **Tasks (P2):** create/assign (multiple assignees, primary, skill + workload recommendations); an 11-status lifecycle enforced in SQL; submissions, versioned reviews and revisions; comments with @mentions; dependencies; files (private bucket) and links; list/board/calendar; workload bands; task settings; inbox notifications and deadline reminders.
- **Availability (P4):** time off blocks (default available), fest-day shifts (members prefer, coordinators/heads confirm, capacity), live duty status; `/availability` page with a people × days grid; directory column, profile card, workload "Away today"; feeds `recommend()` and `duty_conflicts()`.
- **Projects & assets (P5):** cross-committee project workspaces (`/projects`, `/projects/mine`, `/projects/shared`, `/projects/[id]`): lead committee + invited/joined committees, Owner/Contributor/Viewer members, linked tasks (read-only summaries) and events, updates/announcements with pins, comments and @mentions, activity. Asset library (`/assets`, `/assets/[id]`): admin-managed categories, collections, files (≤50 MB, private `assets` bucket) or Drive links, append-only versions, links to projects/events/tasks/collections, review status + usage clearance, archive/restore, server-side search/filter/pagination, grid/list.
- **Events (P3):** events with multi-day sessions and statuses; per-committee coverage requirements; duties with clash detection and authorised overrides; member confirm/change-request flow; SMC content schedule, Digital creatives, Media equipment plan; deliverables linked to tasks; duty schedule, calendar, coverage planner, my assignments, event settings; event notifications and reminders.

- **Operations (P6):** role dashboards with live operational figures; `/now` fest-day Now & Next board (60 s refresh, stale warning, live duty status); cross-committee support requests (`/requests`) with a SQL-enforced lifecycle, staffing and links to real tasks; Brand Kit (`/brand`, official resources only, Super Admin + Digital head curate); `/analytics` (SQL aggregates, no scores); `/reports` with 14 reports and CSV / Excel CSV / print-PDF export (`/reports/export`); read-only activity feed (`/admin/audit`).

## Database (migrations, in order — never edit; add new ones)
1. `20261204000000_core.sql` — editions, committees, `edition_committees`, profiles, `profile_private`, teams, memberships, invites; role enum; helpers (`active_edition_id`, `is_super_admin`, `my_role`, `has_role_at_least`, `is_edition_member`, `leads_team`, `can_grant_role`, `can_see_private`); `handle_new_user`, `accept_my_invites`.
2. `20261205000000_people.sql` — `team_members`, invite lifecycle, skills taxonomy tables, `member_skills`, `skill_suggestions`, `member_equipment`, `portfolio_items`; avatar/portfolio buckets.
3. `20261205000100_skills_taxonomy.sql` — seed categories and 80 skills/software.
4. `20261206000000_tasks.sql` — tasks and related tables, `notifications`, `task_settings`; workflow functions; reminders cron.
5. `20261206000100_task_categories.sql` — default task categories.
6. `20261207000000_events.sql` — events, sessions, `event_committees`, requirements, `event_assignments` (duties), requests, content, deliverables, equipment, activity; `tasks.event_id`, `notifications.event_id`; event cron.
7. `20261207000100_event_config.sql` — event categories, coverage roles, deliverable types.
8. `20261208000000_event_cancel_reason.sql` — cancelled duties carry the event's reason.
9. `20261209000000_availability.sql` — `unavailability`, `shifts`, `shift_signups`, `duty_status`; helpers `can_view_availability`, `can_manage_availability`, `is_own_membership`, `can_view_signup`; `shift_signups_check` trigger.
10. `20261209000100_availability_conflicts.sql` — `duty_conflicts()` returns `unavailable`; `event_assignments_check` treats it as a hard clash (override by coordinator+).
11. `20261210000000_projects_assets.sql` — `projects`, `project_committees`, `project_members`, `project_tasks`, `project_events`, `project_posts`, `project_comments`, `asset_categories` (seeded), `asset_collections`, `assets`, `asset_versions`, `asset_links`, `collab_activity`; `notifications.project_id`; `tasks (id, edition_id)` unique key; private `assets` bucket; helpers `project_role`, `can_view_project`, `can_manage_project`, `can_contribute_project`, `manages_project_committee`, `can_view_asset`, `can_edit_asset`, `curates_assets`; functions `create_project`, `pin_project_post`, `project_task_summaries`, `project_progress`, `set_asset_status`; triggers for activity, notifications, versions and task→asset status sync.
12. `20261211000000_operations.sql` — `support_requests`, `support_request_members`, `support_request_tasks`, `support_request_comments`; `collab_activity.request_id`; `brand_resources`; helpers `can_view_request`, `owns_request`, `handles_request`, `can_staff_request`, `can_manage_brand`; `set_request_status`, `request_task_summaries`; SECURITY INVOKER `analytics_tasks/_members/_skills/_events/_collab` and `activity_feed`; private `requests` and `brand` buckets.
13. `20261212000000_signup_gate.sql` — `hook_before_user_created(event)` (Auth hook, `supabase_auth_admin` only): sign-up only for emails with a live invite, open until the first Super Admin exists. Enabled in `supabase/config.jsonc`; must be enabled by hand in the hosted dashboard.

Key relationships:
- Edition → `edition_committees` → memberships (profile × committee × edition) → `team_members` / `task_assignments` / `event_assignments`.
- Composite FKs including `edition_id` (and `committee_id`) keep children in the same edition/committee; e.g. coverage rows reference `event_committees(event_id, committee_id, edition_id)`.
- `tasks.event_id` is optional (`on delete set null`), and the task's committee must take part in the event. Deliverables and content items point at tasks; their approval state comes from the task.
- `notifications` (one inbox) is shared by tasks, events and projects/assets, with dedupe keys.
- Projects link to tasks/events (never copy them); assets link to many contexts via `asset_links` (one row per target). An asset with `task_id` takes its review status from that task (`tasks_sync_assets`).

## Architecture & permissions
- **Proxy** (`src/proxy.ts`): refreshes the session cookie, redirects signed-out users. Not a security boundary.
- **Server check** (`getSession()` in `src/lib/auth.ts`): `auth.getUser()` every render; uninvited → `/no-access`; not onboarded → `/onboarding`. Server actions re-derive the user.
- **RLS** is the boundary: every query runs as the user. Reads are mostly "edition member" or "member of this committee"; writes check the row's own committee and role through SQL helpers (`can_manage_task`, `can_assign`, `can_manage_event`, `can_manage_coverage`, `can_assign_duty`, …). Column grants block direct writes to status and audit fields.
- **UI hints only:** `access()` (`src/lib/people/access.ts`), `taskAccess()`, `eventAccess()`.
- Roles: member < team_leader < coordinator < head per committee; Super Admin global. Team leaders manage only their team. Cross-committee visibility never grants cross-committee rights.

## Critical existing features (must not break)
- Invite → `/auth/confirm` → `accept_my_invites()` → onboarding.
- Task workflow functions: `create_task`, `set_task_primary`, `set_task_status`, `submit_task_work`, `review_task_submission`, `member_workload`, `send_task_deadline_reminders`; the transition rules in `task_transition_allowed()` mirrored in `src/lib/tasks/workflow.ts` (a unit test checks they match).
- Availability: visibility follows §3 (self / team / team leader's committee / coordinator+ all) — mirrored for UI in `canSeeAvailability()` (`src/lib/availability/availability.ts`); blocks are a hard clash in `event_assignments_check`.
- Event functions: `create_event`, `duty_conflicts`, `confirm_duty`, `resolve_duty_request`, `send_event_reminders`; trigger `event_assignments_check` (refuses clashes unless a coordinator+ gives an override reason; auto-links requirements), the cancellation cascade, the notification triggers.
- Recommendations: `src/lib/tasks/recommend.ts` (tasks and duty dialog), now with an optional `window` that sinks and flags people with overlapping time off. They only suggest; nothing is auto-assigned.
- Projects/assets: project access never grants task rights (`project_task_summaries` shows titles/status only); asset status/clearance change only via `set_asset_status()`; versions are insert-only; hard delete = Super Admin + archived only; storage deletes for asset files are Super Admin only.
- Requests: status only via `set_request_status()` (mirrored by `requestMoves()` in `src/lib/requests/requests.ts`, a unit test parses the SQL); members/tasks linked to a request must belong to the receiving committee (FKs) and task links also need `can_manage_task`.
- Analytics, reports and exports run as the caller (invoker functions + RLS) and are further limited to the committees a coordinator/head runs (`analyticsScope()` in `src/lib/analytics/filters.ts`); exports never include phone numbers.
- `pg_cron` jobs: `task-deadline-reminders` and `event-reminders` (every 15 min).
- Phone privacy (`profile_private`, `can_see_private`) must not be weakened.

## Verification (latest, 2026-12-07, local)
RLS 548/548 (signup_gate 7, operations 71, projects_assets 92, availability 58, core 34, people 101, tasks 101, events 84) · unit 55/55 · db lint and advisors clean · tsc, ESLint, `next build` clean · browser-tested as head, coordinator, team leader, member and Super Admin, desktop and 375 px.

## Known limitations (relevant)
- **Availability gaps:** no recurring weekly class slots, no QR check-in, no directory availability filter, shifts don't feed clash detection.
- **Projects/assets:** files over 50 MB must be Drive links (no resumable upload); no collection nesting; project list loads the edition's projects in memory; no video thumbnails beyond the browser's first frame; a failed version record after a successful upload can leave an unreferenced file (`shortcut:` in `upload-dialog.tsx`).
- **Workload page** overflows ~65 px at 375 px (its table; pre-existing).
- Lists (directory, tasks, events, duties) load the whole edition and filter in memory (`shortcut:` comments); fine at fest scale.
- Event planner sections are keyed by committee slug (`src/lib/events/constants.ts`).
- Draft events are visible to the whole edition (read-only for non-managers).
- In-app notifications only (no email/push/realtime). Google OAuth needs credentials. Invite emails need production SMTP. No remote Supabase project exists yet.
- **Operations:** request attachments ≤10 MB; print/PDF shows the first 300 rows (CSV has all); Brand Kit shared across editions; Now & Next polls every 60 s (no realtime).
- Full list: `docs/progress-history.md` → "Known limitations / open items".

## Next steps
The planned roadmap (Phases 0–6) is complete. No new feature phase is started; wait for the user's instruction.
Production prep is done in code (CSP + security headers in `next.config.ts`, invite-only sign-up hook, runbook). Remaining work is manual setup: follow [PRODUCTION_RUNBOOK.md](PRODUCTION_RUNBOOK.md). Still `soon` in the nav: Admin (no editions screen; the first edition is created with SQL, runbook §7).

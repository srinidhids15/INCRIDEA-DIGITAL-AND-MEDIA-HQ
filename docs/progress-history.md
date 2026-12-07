# Progress history (archive)

Detailed per-phase implementation and verification records, moved verbatim from PROJECT_PROGRESS.md on 2026-12-04. Append new phase reports at the end; do not rewrite past entries.

---

# Project Progress

Last updated: 2026-12-04 (Phase 3)

## Status

| Phase | Status |
|---|---|
| Architecture & PRD ([docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)) | ✅ Done |
| Phase 0 — Foundations | ✅ Done and verified locally |
| Phase 1 — People (directory, onboarding, skills, teams) | ✅ Done and verified locally |
| Phase 2 — Task Management & Work Allocation | ✅ Done and verified locally |
| Phase 3 — Event Management & Coverage Planning | ✅ Done and verified locally |
| Phase 4 | ⏸ Not started (waiting for go-ahead) |

## Phase 0 — what exists

- **App**: Next.js 16.5 (App Router, Cache Components on), TypeScript, Tailwind v4, shadcn/ui (Base UI), Lucide, next-themes.
- **Brand**: official logo copied byte-for-byte to `public/brand/incridea-logo.png`, rendered only via `<Logo />` (height-sized, white chip in dark mode). Monochrome tokens in `globals.css`.
- **Auth**: Supabase email magic link (works locally via Mailpit); Google OAuth wired but disabled until credentials exist; optional `ALLOWED_EMAIL_DOMAIN`.
- **Shell**: collapsible sidebar (future modules shown as "Soon"), top bar with active edition, user menu (theme + sign out), Home page listing your committees and roles, `/no-access` for uninvited users.
- **Database** (`supabase/migrations/20261204000000_core.sql`): editions, committees, edition_committees, profiles, profile_private, teams, memberships, invites; role enum; 8 permission helper functions; auth trigger; invite acceptance (`accept_my_invites`); RLS on every table.

## Verification — 2026-12-04 (local only)

All checks ran against the **local** Supabase stack (`127.0.0.1:54322`). The project is not linked to any remote Supabase project (`supabase/.temp` has no `project-ref`); nothing was pushed anywhere.

| Check | Result |
|---|---|
| Docker + local Supabase | ✅ 12 containers up and healthy (first start pulled ~4 GB of images) |
| `supabase db reset` (migration + seed) | ✅ no errors |
| Tables | ✅ 8 tables, all with RLS enabled |
| Foreign keys | ✅ 15 incl. composite edition↔committee↔team keys |
| Constraints / indexes | ✅ 11 unique/check constraints, 12 indexes incl. "one active edition" and "one pending invite" partial indexes |
| `supabase db lint` | ✅ no schema errors |
| `supabase db advisors` | ✅ 0 findings (9 performance warnings fixed) |
| RLS self-check (`supabase/tests/rls_core.sql`) | ✅ 33/33 pass: anon, outsider, member, coordinator, head, super admin, invite acceptance |
| `tsc --noEmit` | ✅ |
| `eslint` | ✅ |
| `next build` | ✅ |
| Client bundle secret scan | ✅ no secret/service-role/JWT secret; domain setting stays server-side |
| Live auth in browser | ✅ signed-out redirect, magic link → callback → session, uninvited → `/no-access`, invite → membership → Home as SMC Head, sign out, theme switch, domain restriction rejects outside email, stale session for deleted user lands on `/login` |

### Bugs found and fixed during verification

1. **Memberships query always failed** (`PGRST200`): `committee_id` only referenced `edition_committees`, so the API couldn't join `committees`. Added direct FKs on memberships/teams/invites. Invited users were wrongly shown "no access".
2. **Query errors looked like "no access"**: `getSession` now throws on DB errors instead of treating them as zero memberships.
3. **Infinite redirect loop** for a valid JWT of a deleted/banned user (`/` ↔ `/login`): login page now checks the session with the Auth server (`getUser`) instead of only decoding the JWT.
4. **Disabled Google provider showed a raw JSON 400 page**: login page now only shows the Google button when Supabase reports it enabled.
5. **Proxy dropped Supabase's no-cache headers** on session refresh (risk: CDN caching a response carrying someone's session cookie) and lost cookie updates on redirect. Both fixed.
6. **Dev error `Date.now()` during prerender** (Supabase auth reads the clock): session reads are marked request-time with `await connection()`.
7. **RLS performance**: `auth.uid()` evaluated once per query, not per row; `for all` write policies split so each action has one policy.

## Phase 1 — People (2026-12-04)

### Features
- **Directory** (`/people`): table and compact card views; search by name/email; filters for committee, team, academic year, skills, software, minimum level and active/inactive; sort by name/year/joined/best match; 25 per page. Everything lives in the URL, so views can be shared.
- **Smart search**: "Advanced Premiere Pro editor" → people with Premiere Pro at Advanced or above, active, with members of committees linked to the skill ranked first. Level words, skill names and aliases are recognised; role words like "editor" are ignored once a skill matches. Plain names fall through to text search.
- **Profile** (`/people/[id]`): Overview, Committee membership (edition, committee, teams, role, reporting head, joining date, status), Skills, Software, Equipment, Portfolio, Availability (work preferences and wants-to-learn; weekly availability arrives with that module). Phone is shown only where RLS allows it.
  - Coordinators+ of the person's committee, and leaders of a team they're in, can verify skills.
  - People who can grant the role get role-change and deactivate/reactivate controls; nobody can do this to themselves.
- **My profile** (`/settings/profile`): details, avatar upload (2 MB), skills/software picker with level and flags (currently learning, wants to learn, available for work, preferred), skill suggestions, portfolio links and up to 6 images (5 MB), equipment (owned/borrowed, availability, notes). A completion meter links straight to whatever is missing.
- **Invitations** (`/people/invites`, coordinators+): invite dialog (email, name, committee, role limited to what you may grant, optional team, invited by = you). States: pending, accepted, expired, revoked. Resend, revoke and reopen are supported. Duplicate open invites are blocked, as are invites to people who are already active members.
- **Acceptance**: the email link opens `/auth/confirm` (works on any device). That route verifies the link, checks the domain and runs `accept_my_invites()`, which skips revoked and expired invites, never demotes and never duplicates. The member then joins the invited team and lands on `/onboarding` (welcome → details → skills) until they finish. There is still no public registration.
- **Committees** (`/committees/[slug]`): head, coordinators, active/total members, teams with leader and size, skill and software distribution, pending invites (coordinators+), and a member table with role/status controls.
- **Teams** (`/teams`, `/teams/[id]`): coordinators+ can create, rename, describe, deactivate and set the leader. Leaders and coordinators+ manage the roster. Members can be in several teams. Each team shows its skills and software mix. No team is hardcoded.
- **Skills Library** (`/admin/skills`, heads and Super Admin): categories (add, rename, order, activate/deactivate), skills and software (add, rename, aliases, committee links, activate/deactivate, usage count), and suggestion review (approve into a category, or reject).
- **Home dashboards**:
  - Everyone sees their own profile completion, committees, teams and top skills.
  - Heads and coordinators also see, per committee: active members, teams, pending invites, incomplete profiles, team sizes, and skill and software distribution.
  - Super Admin sees the whole edition: active members, members by committee and by year, pending invites, team count, incomplete profiles and top skills.

### Database (forward-only; core migration untouched)
- `20261205000000_people.sql`:
  - Helpers `profile_visible`, `can_manage_skills`, `can_verify_skills` and `set_skill_verified`.
  - `profiles.bio` and `profiles.work_preferences`; `teams.is_active`.
  - `team_members` (multi-team; replaces `memberships.team_id`, with backfill). Team leads must be members of the team's own committee and edition, enforced by composite FKs.
  - Invite lifecycle columns, plus a new `accept_my_invites()`.
  - New tables: `skill_categories`, `skills`, `skill_committees`, `member_skills` (proficiency 1–4 plus flags and verification), `skill_suggestions`, `member_equipment` and `portfolio_items` (max 6 images).
  - `avatars` and `portfolio` storage buckets.
  - RLS and column grants on all of it.
- `20261205000100_skills_taxonomy.sql`: the three committees; 13 categories; 80 skills and software tools with search aliases and committee links (ability names, not job titles).
- `supabase/seed.sql`: 24 fictional `@example.com` people, 8 teams, 106 member skills, equipment, links and 4 invites in different states. Dev only.
- Types: `npm run gen:types` → `src/lib/database.types.ts`; both Supabase clients are typed.

### Verification — 2026-12-04 (local only)
| Check | Result |
|---|---|
| `npx supabase db reset` (local) | ✅ 3 migrations + seed |
| RLS tests (`npm run test:rls`) | ✅ 135/135: anonymous, uninvited, inactive member, member, team leader, coordinator, head, invite acceptance, super admin, data integrity |
| Unit tests (`npm test`) | ✅ 9/9 (smart search parser, directory filters) |
| `supabase db lint` / `db advisors` | ✅ no errors / no issues |
| `tsc`, ESLint, `next build` | ✅ clean |
| Storage | ✅ own folder 200; other user's folder 403; wrong type 415; over 2 MB 413 |
| Browser tests | ✅ Exercised by hand, logged in as each role (head, team leader, member, Super Admin; mobile width checked) |

What the browser tests covered:
- Directory search, smart search, filters and card view.
- Profile sections and phone hidden from a team leader.
- Skill verify; add skill; change level.
- Invite → email → accept on a fresh session → team joined → onboarding → home.
- Suggest skill → approve.
- Team leader adds a teammate but sees no rename or leader controls.
- Head changes a member's role.
- Dashboards for every role.

### Bugs found and fixed during Phase 1
- `member_skills` upsert failed with a permission error: `ON CONFLICT DO UPDATE` writes the key columns, which members may not update. It's now update-then-insert.
- Pages under Cache Components need their own `instant = false` (the layout's isn't inherited).
- Base UI `Button` rendering a `Link` needs `nativeButton={false}`.
- Email links used PKCE and failed when opened on another device or browser. They now use `token_hash` templates and `/auth/confirm`.

## Phase 2 — Task Management & Work Allocation (2026-12-04)

### Features
- **Create task** (`/tasks/new`): title, description, committee, optional team, category, deliverables, instructions, reference links, priority, start date, deadline (entered and shown in Asia/Kolkata, stored in UTC), required skills. Assign to one or more people (star marks the primary), or pick a team, review its members and confirm. A whole committee is never auto-assigned. Files are attached on the task page once it exists.
- **Recommendations**: while assigning, active members are ranked by matching skills (level, verified, "available for work", preferred), then by lightest current workload. Suggestions only; nothing is assigned automatically. The form says plainly that weekly availability isn't tracked yet.
- **Status lifecycle** (11 statuses: Backlog, Assigned, Accepted, In Progress, Blocked, Submitted for Review, Under Review, Revision Required, Approved, Completed, Cancelled). Allowed moves and who may make them live in one SQL table (`task_transition_allowed`), mirrored in `src/lib/tasks/workflow.ts`; a unit test fails if the two drift. Status columns can't be written directly: changes go through `set_task_status`, `submit_task_work` and `review_task_submission`. Nobody can review or approve their own work. Every change records who and when; blocking needs a reason. Cancel, reopen, reassign and unassign are written to the activity log. A passed deadline only marks the task overdue; it never completes it.
- **Views** (`/tasks`, `/my-work`): All / Mine / To review scopes; table with search (title and assignee), filters (committee, team, status, priority, deadline bucket), sort and 25-per-page pagination; Kanban board with drag-and-drop that only offers legal moves for your role, plus a "Move to" menu (keyboard and touch friendly); month calendar. Team and committee pages link to their filtered task lists. All state is in the URL.
- **Task page** (`/tasks/[id]`): details, assignees (add, remove, change primary; acceptance shown), the actions your role allows, deadline label, skills, dependencies ("blocked by", same edition, cycles refused), references and files, submissions with versions and their reviews, threaded comments (one reply level) with @mentions, and a merged activity/status timeline. Edit at `/tasks/[id]/edit`; heads can delete.
- **Review workflow**: assignee submits a version (links, files, note) → reviewer starts review → approve or request revision (feedback required) → assignee resubmits v2… → manager marks completed.
- **Files and links**: private `task-files` bucket, 10 MB per file, images (JPG/PNG/WebP/GIF) and PDF only, served through short-lived signed URLs. Video and large footage go in as links (Drive, YouTube, Figma…), never uploaded.
- **Workload** (`/tasks/workload`, coordinators+ and team leaders): open and overdue tasks per member with Available / Normal / High / Overloaded bands, plus per-team totals and per-head averages. Bands are set per committee in Task settings (defaults 2 / 4 / 6). Counts come from the `member_workload()` RPC, so workload is visible without exposing other committees' tasks.
- **Task settings** (`/admin/task-settings`, heads): per-committee categories (add, rename, reorder, deactivate) and workload bands. Categories are data, not hardcoded; defaults seeded for SMC, Media and Digital.
- **Inbox** (`/inbox`) with an unread badge in the sidebar: assigned, reassigned, unassigned, mentioned, commented, submitted, revision requested, approved, completed, cancelled, blocked, deadline changed, due soon (24 h) and overdue. Reminders come from a `pg_cron` job every 15 minutes, de-duplicated so each fires once. No realtime chat.
- **Dashboards**: everyone sees their open, due-today, overdue, revision and completed counts plus upcoming deadlines and things waiting for their review. Team leaders get a section per team (open, overdue, pending review, member workloads, deadlines). Heads and coordinators get committee task stats, tasks by status, overdue and upcoming lists, and high workloads. Super Admin sees edition-wide stats, per-committee progress and workload distribution.

### Database (forward-only; earlier migrations untouched)
- `20261206000000_tasks.sql`:
  - Enums `task_status`, `task_priority`.
  - Tables: `task_categories`, `tasks`, `task_assignments` (one primary per task), `task_skills`, `task_dependencies`, `task_comments`, `task_submissions`, `task_reviews`, `task_attachments`, `task_status_history`, `task_activity`, `notifications`, `task_settings`. Edition-aware, with composite FKs so a task's team, category and assignees must belong to its own committee and edition. Indexes on every FK and on the list/filter paths.
  - Access helpers: `can_view_tasks`/`can_view_task` (any member of the committee, or Super Admin), `can_manage_tasks`/`can_manage_task` (coordinator+ of the committee, or leader of the task's team), `can_review_task` (manager who isn't an assignee), `can_participate_task` (manager or assignee), `can_assign` (active member of the same committee and edition; team leaders only within their team).
  - Workflow functions `create_task`, `set_task_primary`, `set_task_status`, `submit_task_work`, `review_task_submission`, `send_task_deadline_reminders`, `member_workload`. Triggers write status history, activity and notifications.
  - Column grants stop clients from writing status, timestamps or audit fields directly.
- `20261206000100_task_categories.sql`: default categories for SMC, Media and Digital.
- `supabase/seed.sql`: 16 fictional tasks across every status, with assignments, a dependency, a comment and a link. Dev only.

### RLS policies
| Table | Read | Write |
|---|---|---|
| `tasks` | committee members, Super Admin | insert/update: task managers (team leaders only for their team); delete: head+ |
| `task_assignments` | committee members | insert: `can_assign`; update/delete: task managers |
| `task_skills`, `task_dependencies` | task viewers | task managers (dependency target must be visible) |
| `task_comments` | task viewers | insert: managers and assignees; edit: author; delete: author or manager |
| `task_attachments` + `task-files` storage | task viewers | add: managers and assignees; delete: uploader (unsubmitted files) or manager |
| `task_submissions`, `task_reviews`, `task_status_history`, `task_activity` | task viewers | none directly; only via the security-definer workflow functions |
| `task_categories`, `task_settings` | all signed-in | head+ of that committee |
| `notifications` | own only | mark read / delete own; created only by triggers |

### Verification — 2026-12-04 (local only)
| Check | Result |
|---|---|
| `npx supabase db reset` (local) | ✅ 5 migrations + seed |
| RLS tests (`npm run test:rls`) | ✅ 236/236 (core 34, people 101, tasks 101). Task tests cover anonymous, uninvited, other-committee member, member, assignee, team leader, coordinator, head and Super Admin; illegal transitions; self-approval; cross-committee assignment; dependency cycles; direct status writes; storage paths |
| Unit tests (`npm test`) | ✅ 24/24 (workflow table matches SQL, IST dates and deadline buckets, recommendations, list filters, plus Phase 1) |
| `supabase db lint` / `db advisors` | ✅ no errors / no issues |
| `tsc`, ESLint, `next build` | ✅ clean |
| Browser tests | ✅ By hand as head, team leader and member; desktop and mobile (375 px) |

What the browser tests covered:
- Head creates a task with skill recommendations, two assignees and a primary.
- Comment with a mention, then the notification arrives.
- Board drag-and-drop with an illegal move refused by the server.
- Member: accept → start → upload a file (signed URL) → submit v1.
- Head requests a revision (the assignees are notified), member submits v2, head approves and marks it completed.
- Workload, calendar, inbox, task settings and edit pages.
- Team leader: dashboard team section; the new-task form is limited to their team; task settings refused.
- Mobile: table and board scroll inside themselves with no page overflow; the task page stacks.

### Bugs found and fixed during Phase 2
- The task timeline built every message for every row, so a missing priority crashed the page. Messages are now built lazily.
- The Kanban board stretched the whole page. Fixed with `min-w-0` on the app content area.
- Custom permission messages from SQL (42501) were being replaced with a generic error. They now pass through unless they look like raw RLS text.
- The select placeholders, the assignee row overflow and the workload team-name clipping were fixed.

### Phase 2 files
- Migrations and tests: `supabase/migrations/20261206000000_tasks.sql`, `20261206000100_task_categories.sql`, `supabase/tests/rls_tasks.sql`, `supabase/seed.sql` (appended).
- Library: `src/lib/tasks/` (`workflow`, `dates`, `workload`, `recommend`, `list`, `queries`, `actions`, plus tests).
- UI: `src/components/tasks/task-badges.tsx` and `src/app/(app)/`:
  - `tasks/` (list, board, calendar, filters, form, `new`, `[id]`, `[id]/edit`, `workload`);
  - `my-work/`, `inbox/`, `admin/task-settings/`.
- Changed:
  - `nav.ts` and the sidebar (inbox badge);
  - the app layout;
  - the home dashboard;
  - the team and committee pages (task links);
  - `src/lib/people/result.ts`.

## Phase 3 — Event Management & Coverage Planning (2026-12-04)

### Features
- **Events** (`/events`, `/events/new`, `/events/[id]/edit`):
  - Fields: name, unique code per edition, category, description, poster (`event-covers` bucket), venue and venue details, coordinator (named person or HQ member), requirements, instructions, reference links.
  - Each event has one or more dated sessions (multi-day events, each session ≤ 24 h, optional own venue); the event's start and end follow its sessions automatically.
  - Statuses: Draft, Planning, Scheduled, Ongoing, Completed, Cancelled. Cancelling needs a reason, stands every duty down and notifies the people on duty. Only drafts can be deleted.
  - List tabs: All, Upcoming, Ongoing, Completed, My events. Search, filters (committee, category, status, venue) and sort, all kept in the URL; cards on phones, a table on wider screens.
  - Categories are data (Event settings), not hardcoded.
- **Event workspace** (`/events/[id]`):
  - Overview: 8 stats, coverage status, committee cards, sessions and the event's tasks.
  - One tab per participating committee: responsibilities, coverage requirements, coverage sheet by area, then the committee's own planner — SMC content schedule, Digital creatives (type, format, dimensions, brief), Media equipment plan with warnings. Every committee has deliverables.
  - Duty schedule tab: open change requests (approve or decline with a note) and duties grouped by day.
  - Activity tab: the audit trail in plain language.
- **Coverage requirements and duties**:
  - Requirements: role (from the committee's configurable coverage roles), optional session, count and mandatory flag. Required / filled / confirmed / unfilled shown per role, per committee and per event; mandatory gaps are flagged.
  - Duties: member, responsibility, optional role and team, report time, shift, location, instructions and equipment notes. A duty that matches a requirement's role and session fills it automatically.
  - The assign dialog suggests members by the role's skill and current task load, shows each person's busy windows, and runs a conflict check before saving. Nobody is ever assigned automatically.
  - Conflicts checked across all of a person's committees: overlapping duties, being at two venues at once, and task deadlines falling inside the shift. Hard clashes are refused by the database unless a coordinator or head gives an override reason, which is stored on the duty and in the activity log. Team leaders can assign within their team but cannot override.
  - Heads and coordinators can edit, reschedule, reassign, cancel (with reason), restore and complete duties. Each change notifies the member(s) affected and is logged. Duties are never deleted.
- **Members** (`/my-events`): upcoming duties with event, responsibility, report time, shift, venue, team leader, instructions and equipment. They can confirm, or request a change (schedule conflict, change needed, can't attend) with a message; they cannot edit the schedule. Request status and the decision note are shown, plus event tasks assigned to them and past or cancelled duties. Upcoming duties also appear on profile pages and the dashboard.
- **Duty schedule** (`/duties`): day (default), week, by-member and by-event views; filters for committee, member, event and cancelled duties; previous/next/today. Overlapping duties are marked. Phone-first cards.
- **Event calendar** (`/events/calendar`): month, week, day and list views of sessions and deliverable deadlines; day and list show coverage. Filters: committee, category, venue, status, member. All in India time; days are computed on IST calendar dates so nothing shifts.
- **Coverage planner** (`/coverage`, coordinators+): every upcoming or ongoing event × committee with required, filled, confirmed, unfilled and pending deliverables; "only with gaps" filter; each row opens that committee's tab.
- **Task integration**: deliverables and content items link to a task. "Create task" calls the existing `create_task` workflow (assignee, deadline, title prefixed with the event), and the item's approval state is read from the task (submissions, revisions, approval). Existing tasks can be linked instead. No second task lifecycle exists. Tasks carry an optional `event_id`; the task page links back to the event. Tasks without an event work as before.
- **Equipment**: lines can point at a member's listed gear, college, rental or other. A member's listing is never treated as available: lines start as "Requested" and warn until confirmed, when the owner lists the item as limited or unavailable, when the item was removed, or when the same item is reserved for an overlapping window elsewhere.
- **Notifications** (existing inbox, de-duplicated): new duty, duty changed/rescheduled, reassigned (old and new member), cancelled, restored, event time or venue changed, change requested (to the committee's coordinators+ and team leader), request approved or declined, duty within 24 h, deliverable due (items without a task; task deadlines already remind), and a once-a-day mandatory coverage gap alert for events within 3 days. Reminders run from the `event-reminders` `pg_cron` job every 15 minutes.
- **Event settings** (`/admin/event-settings`, heads): event categories (shared), and each headed committee's coverage roles (area and the skill used to suggest people) and deliverable types. Add, rename, reorder, deactivate.
- **Navigation**: new Events group — Events, Event Calendar, Coverage Planner (coordinator+), Duty Schedule, My Event Assignments, Event Settings (head). The "Events & Coverage" placeholder is gone.
- **Dashboard**: my upcoming duties for members; for coordinators, heads and Super Admin, upcoming/ongoing events, events with mandatory gaps, open change requests and a coverage-gap list.

### Database (forward-only; earlier migrations untouched)
- `20261207000000_events.sql`:
  - Enum `event_status`. Config tables `event_categories`, `coverage_roles`, `deliverable_types`.
  - Tables: `events`, `event_sessions`, `event_committees`, `event_requirements`, `event_assignments` (duties), `event_assignment_requests`, `event_content_items`, `event_deliverables`, `event_equipment`, `event_activity`.
  - Coverage rows hang off `event_committees` through composite FKs (event, committee, edition), so a committee can only plan an event it takes part in, within the same edition. Unique code per edition; one open change request per duty; one requirement per (event, role, session). Check constraints on spans and lengths; indexes on every FK and lookup path.
  - `tasks.event_id` (FK on event + edition, `on delete set null`) with a trigger requiring the task's committee to participate; `notifications.event_id`.
  - Access helpers: `can_create_events`, `can_manage_event`, `can_manage_coverage`, `can_assign_duty`, `can_manage_duty`, `is_duty_assignee`.
  - `duty_conflicts()` RPC; the `event_assignments_check` trigger refuses clashes unless overridden by a coordinator+ with a reason, blocks duties for inactive members and closed events, and links requirements.
  - Functions `create_event`, `confirm_duty`, `resolve_duty_request`, `send_event_reminders`; triggers for session spans, cancellation, time/venue change notices, duty notifications and the activity log.
  - Storage bucket `event-covers` (public-read, images ≤ 5 MB, written by event managers).
- `20261207000100_event_config.sql`: 9 event categories, 44 coverage roles mapped to skills (Media photography/videography/post-production, SMC social media, Digital creatives) and 20 deliverable types.
- `20261208000000_event_cancel_reason.sql`: stood-down duties carry the event's cancellation reason, so members see why.
- `supabase/seed.sql` (appended): 8 fictional events covering every status (one ongoing, one cancelled, one completed, a draft), a multi-day event, intentional coverage gaps, an authorised override, an open change request, deliverables, content items, equipment and event-linked tasks.

### RLS policies
| Table | Read | Write |
|---|---|---|
| `events`, `event_sessions` | edition members | create: coordinator+ anywhere; edit: Super Admin, the creator, or coordinator+ of a participating committee; delete: Super Admin, or a draft by a manager |
| `event_committees` | edition members | join: event manager or the committee's own coordinator+; edit/withdraw: that committee only |
| `event_requirements`, `event_content_items`, `event_deliverables`, `event_equipment` | edition members | coordinator+ of that committee only |
| `event_assignments` | edition members (the duty sheet) | coordinator+ of the committee, or the team's leader for their teammates; no deletes; members can't write (confirm goes through `confirm_duty`) |
| `event_assignment_requests` | the requester, and whoever manages the duty | insert: the duty's own member only; resolved through `resolve_duty_request` (coordinator+) |
| `event_activity` | edition members | triggers only |
| config tables | all signed-in | heads (categories: any head or Super Admin) |
| `event-covers` storage | public | event managers, under the event's folder |

Seeing another committee's plan never grants the right to change it: every write checks the committee of the row itself.

### Verification — 2026-12-04 (local only)
| Check | Result |
|---|---|
| `npx supabase db reset` (local) | ✅ 8 migrations + seed |
| RLS tests (`npm run test:rls`) | ✅ 320/320 (core 34, events 84, people 101, tasks 101). Event tests cover anonymous, uninvited, member, assignee, team leader, coordinator and heads of other committees; duty clashes, overrides and who may give them; change requests; task linking across committees; cancellation; reminders and their de-duplication; and isolation from another edition |
| Unit tests (`npm test`) | ✅ 32/32 (adds coverage counts, clash detection, equipment warnings, event timing, IST day arithmetic) |
| `supabase db lint` / `db advisors` | ✅ no errors / no issues |
| `tsc`, ESLint, `next build` | ✅ clean |
| Browser tests | ✅ by hand as Media head, team leader, member and Super Admin; desktop and mobile (375 px) |

What the browser tests covered:
- Head created a two-session event, edited it, added a mandatory requirement and assigned a duty from it (requirement filled).
- A second, overlapping duty showed the conflict warning; saving stayed disabled until an override reason was given, and the reason was recorded on both duties and in the activity log.
- The member received both notifications, confirmed one duty and requested a change on the other. The head and coordinator were notified; the head approved with a note and reassigned the duty to another member (both notified, clash gone).
- Deliverable → Create task opened a real task with the right assignee, deadline and event link.
- Equipment from a member who lists it as unavailable showed both warnings.
- Cancelling the event required a reason, stood down both duties and notified both members; the linked task stayed open.
- Duty schedule (all views), calendar (month, list), coverage planner, event settings, dashboards, plus role checks: team leader redirected from the planner and refused settings; member sees no planner or settings links.
- Phase 0–2 pages (home, my work, inbox, tasks, new task, people, teams, profile settings, committee and invite pages) load without errors.

### Bugs found and fixed during Phase 3
- The session row in the event form overflowed its column, hiding the session name and venue inputs (typing went into the venue). It now stacks in two rows.
- Duty cards squeezed the member's name next to the status badge; the name has its own line.
- The duty cancellation notice said only "Event cancelled"; it now includes the reason (new migration).
- Change-request status flips were logged twice and restoring a duty was mislabelled; requirement auto-linking was added so duties fill requirements by role.
- Super Admin's dashboard showed an empty "My upcoming duties" card; hidden for people without a committee.

### Phase 3 files
- Migrations and tests: `supabase/migrations/20261207000000_events.sql`, `20261207000100_event_config.sql`, `20261208000000_event_cancel_reason.sql`, `supabase/tests/rls_events.sql`, `supabase/seed.sql` (appended).
- Library: `src/lib/events/` (`constants`, `schedule` + test, `queries`, `actions`).
- Components: `src/components/events/` (`event-badges`, `url-filters`, `duty-card`).
- Pages in `src/app/(app)/`: `events/` (list, `new`, `[id]` with `event-ui` and `planner-ui`, `[id]/edit`, `calendar`, `event-form`), `duties/`, `my-events/`, `coverage/`, `admin/event-settings/`.
- Changed: `nav.ts`; the home dashboard; the profile page (upcoming duties); the task page (event link); `src/lib/tasks/queries.ts` (`event_id`); generated database types.

## Phase 4 — Availability & Scheduling (2026-12-04)

### Features
- **Time off (unavailability blocks)**: members add exams, classes, travel or other blocks (whole days or exact times, India time). Everyone counts as available unless they add a block. Coordinators and heads can add blocks for members of their committee, and team leaders for their teammates.
- **Fest-day shifts**: coordinators and heads publish shifts for their committee (label, time, optional capacity). Members mark the shifts they prefer and can withdraw. Managers confirm, unconfirm, remove, or add someone directly. The database enforces the capacity limit.
- **Live duty status**: one tap for On duty, Break or Off duty, with an optional venue. It shows in the team grid and on profiles.
- **`/availability` page** (the nav item is live now): my time off, live status, the shifts of my committees, and a 14-day people × days grid (Away, Part of the day, confirmed Shift) with a committee filter and week navigation. The grid scrolls inside its own box on phones.
- **Where it shows up**: an Availability column in the directory (Available, Away today, or the next block); the profile Availability card (live status and upcoming blocks, or a note saying who can see them); "Away today" on the Workload page.
- **Assignee pickers**: `recommend()` takes a time window. Candidates with a block that overlaps it drop to the bottom of the list and are flagged ("away: Exams"). The duty dialog uses the duty's time slot. The task form uses the 24 hours before the deadline.
- **Clash detection**: `duty_conflicts()` returns `unavailable` rows (the reason only, never the note). The `event_assignments_check` trigger treats them as hard clashes, so the duty is refused unless a coordinator or head gives an override reason. The duty dialog shows "Unavailable: travelling" with its time range.
- Removed the "weekly availability isn't tracked yet" notes (task form, duty dialog, workload, profile).

### Database (forward-only; earlier migrations untouched)
- `20261209000000_availability.sql`: `unavailability`, `shifts`, `shift_signups` (composite FKs to `shifts` and `memberships` carry edition and committee), `duty_status`. Helpers: `can_view_availability`, `can_manage_availability`, `is_own_membership`, `can_view_signup`. Trigger: `shift_signups_check` (active members only; capacity; stamps `confirmed_by`). Column grants keep `created_by` and `confirmed_by` out of direct writes.
- `20261209000100_availability_conflicts.sql`: `create or replace` of `duty_conflicts()` (adds `unavailable`) and `event_assignments_check()` (treats it as a hard clash; message shows the block's dates).
- Seed (appended): four blocks (Neha exams, Siddharth travel, Lakshmi class, Manish exams), seven shifts across the three committees with preferences and confirmations, and two live statuses. None of the blocks overlaps a seeded duty.

### RLS policies
- Viewing others' availability follows §3: yourself, Super Admin, any coordinator or head, team leaders for their own committee, and members for people who share a team with them. This applies to blocks, signups and live statuses. Published shifts are visible to the whole edition.
- Marking availability or status: yourself, a coordinator or head of one of the person's committees, the person's team leader, or Super Admin. Only within an edition the person belongs to.
- Shifts: only that committee's coordinators and heads publish, edit or delete them. Signups: a member may insert or delete only their own `preferred` row. Confirming (update) is for coordinators and heads only.

### Verification — 2026-12-04 (local only)
| Check | Result |
|---|---|
| `npx supabase db reset` (local) | ✅ 10 migrations + seed |
| RLS tests (`npm run test:rls`) | ✅ 378/378 (availability 58, core 34, events 84, people 101, tasks 101) |
| Unit tests (`npm test`) | ✅ 38/38 (adds block overlap, day states, block labels, the visibility rule, and availability-aware ranking) |
| `supabase db lint` / `db advisors` | ✅ no errors / no issues |
| `tsc`, ESLint, `next build` | ✅ clean |
| Browser tests | ✅ as Media head, Media team leader, Media member, SMC coordinator and Super Admin; desktop and 375 px |

What the browser tests covered:
- Head: confirmed a preference (count went from 2/4 to 3/4); set their live status; added time off for a member (stored with `created_by` = head). On the Pro Show duty dialog, Siddharth was flagged "away: Travelling", and "Check & assign" showed "Unavailable: travelling" with the override field. In the task form, a deadline flagged Lakshmi (Class) and Siddharth (Travelling) and ranked them last.
- Member: the grid shows only their team (3 people); no publish or confirm controls; preferred and withdrew a shift; added whole-day time off (shown as "Tue, 15 Dec – Wed, 16 Dec"); set Break. The directory column showed availability only for teammates ("—" for others). The profile card shows a teammate's block, and for someone outside the team a note saying who can see it.
- Team leader: the grid shows the whole committee (9 people); the time-off "Who" list offers only their teammates.
- Coordinator: the grid shows everyone (22 people); manages only SMC shifts; published a shift.
- Super Admin: sees and manages every committee's shifts; deleted a shift through the confirmation dialog.
- Every app route returned 200; no horizontal overflow at 375 px on `/availability`, the directory or profiles.

### Bugs found and fixed during Phase 4
- **Profile pages returned a 500 for anyone with a membership (from Phase 3).** The upcoming-duties query embedded `events` directly from `event_assignments`, which has no direct FK to `events` (PGRST200). It now embeds through `event_committees`.
- The 15-column grid widened the whole page on narrow screens; it now scrolls inside its own box (`contain: inline-size`, plus `relative` so the screen-reader-only text doesn't escape).
- Whole-day blocks read as "…, 17 Dec, 12:00 am" for a block ending on the 16th; they now show day ranges.

### Phase 4 files
- Migrations and tests: `supabase/migrations/20261209000000_availability.sql`, `20261209000100_availability_conflicts.sql`, `supabase/tests/rls_availability.sql`, `supabase/seed.sql` (appended).
- Library: `src/lib/availability/` (`availability` + test, `queries`, `actions`).
- Page: `src/app/(app)/availability/` (`page.tsx`, `availability-ui.tsx`).
- Changed: `nav.ts` (Availability is live); `src/lib/tasks/recommend.ts` + test (window/away); `tasks/form-data.ts`, `tasks/task-form.tsx`; `events/[id]/page.tsx`, `planner-ui.tsx`; `src/lib/events/actions.ts` (`Conflict` kind); `people/page.tsx` (column); `people/[id]/page.tsx` (card + PGRST200 fix); `tasks/workload/page.tsx`; generated database types.

## Phase 5 — Collaboration & Asset Library (2026-12-04)

### Features
- **Project workspaces** (`/projects`, `/projects/mine`, `/projects/shared`, `/projects/[id]` with Overview · Updates · Assets · Activity): name, description, cover image, owner, lead committee, start/target dates, priority, status. Coordinators/heads create projects for their committee (`create_project`, creator becomes Owner).
- **Cross-committee collaboration:** owners invite committees; the invited committee's coordinator/head accepts (or declines/leaves) and staffs it from their own members. Roles Owner / Contributor / Viewer; the lead committee's head also manages. Coordinators/heads of a participating committee can view without being members.
- **Linked work, not copies:** tasks and events are linked; other committees see linked tasks only as title/status/due summaries (`project_task_summaries`) and can't open or change them. Progress counts approved/completed tasks (`project_progress`).
- **Updates:** updates (contributors) and announcements (owners), reference links, `@Full Name` mentions (resolved against project members only), comments, pinning by owners, activity history. No real-time chat; task comments stay in Tasks.
- **Asset library** (`/assets`, `/assets/[id]`): categories are data (seeded Photography/Videography/Digital/Social Media groups; heads and Super Admin add/disable), collections (coordinator+), upload several files at once (one asset each) or a Drive/external link, tags, visibility (edition / committee + linked projects / restricted), owning committee, associated task.
- **Versions:** append-only (`asset_versions`): number, uploader, date, change note, task and approval reference (a submission of that task). A new version never overwrites; a manually approved asset drops back to Draft/Internal.
- **Usage status:** Draft / Under review / Approved / Published / Archived. Task-linked assets take their review state from the task workflow (`tasks_sync_assets`); otherwise coordinators/heads approve and publish. Clearance labels Internal only / Approved for social media / Approved for public distribution / Restricted; social/public require approval. Archive/restore keep history; hard delete is Super Admin + archived only, with a typed confirmation.
- **Search:** server-side filtering and pagination (24 per page) over name, file name, description, tags, category, committee, event, project, collection, uploader, upload date range, status and "revised (v2+)"; grid (image/video thumbnails via signed URLs) and list views.
- **Notifications** (existing inbox, `notifications.project_id`): project invitations (to the committee's managers), membership added/changed/removed, updates/announcements (members), mentions (instead of, not in addition to, the update notice), comments on your update, committee joined, new asset versions (deduped per version), approval of your asset (deduped per status). Metadata edits don't notify.
- Nav: Projects group with Projects, My Projects, Shared With Me, Asset Library.

### Database (forward-only; earlier migrations untouched)
- `20261210000000_projects_assets.sql`: tables listed in DEV_HANDOFF; composite FKs carry `edition_id` (and `committee_id`) — e.g. members reference `memberships (id, edition_id, committee_id)` and `project_committees (project_id, committee_id)`, so only joined committees' active members can be added; `asset_links` has exactly one target and is unique per (asset, target). Added `tasks (id, edition_id)` unique key for edition-safe links.
- **Storage:** new private bucket `assets` (50 MB, JPG/PNG/WebP/GIF/PDF/MP4/WebM/MOV/MP3/WAV/ZIP; no SVG). Paths `<asset id>/<file>` and `projects/<project id>/<cover>`. Read = can view the asset/project; upload = can edit the asset / manage the project; delete = Super Admin (covers: project managers). Downloads and previews use 1-hour signed URLs. Existing avatar/portfolio/task-files/event-covers buckets unchanged.

### RLS policies
- Projects and their children: read `can_view_project`; projects updated only by managers (column grants, created via RPC); committee invites by managers, acceptance only by that committee's coordinator+; members added by managers or (non-owner) by the member's committee coordinator+; last-owner guard; members may leave.
- Assets: read `can_view_asset` (plus the uploader inline, needed for insert…returning); insert into your own committee only; edit by uploader, committee coordinator+, the associated task's assignees, Super Admin; `status`/`clearance` not grantable (only `set_asset_status`); versions insert-only; `collab_activity` written only by triggers, readable by project/asset viewers (project rows only by project viewers).

### Verification — 2026-12-04 (local only)
- `db reset` (11 migrations + seed: 2 projects, posts/comments, 3 collections, 7 link-based assets) · RLS 470/470 (new `rls_projects_assets.sql`: 92 checks — visibility per role, creation, invites/acceptance, staffing, owner guard, task isolation, mentions not leaking, pins, asset visibility/editing, versions immutable, status derived from tasks, archive/restore, delete safeguards, links, categories/collections, storage read/insert, activity) · unit 46/46 · db lint/advisors clean · tsc, ESLint, build clean.
- Browser: Rohan (Media head) accepted the Branding invite, staffed it, posted with a mention, uploaded 2 files, approved, cleared for social, added v2 (reset to Draft), archived/restored, downloaded via signed URL; Pooja (member, viewer) read-only + comments, Storage API delete refused; Kavya (team leader, contributor) linked a task; Karthik (SMC coordinator) sees the shared project and its linked Media assets, Branding Kit 404; Super Admin sees all and hard-deleted an archived asset with its files. Desktop and 375 px; all earlier routes 200.

### Bugs found and fixed during Phase 5
- Asset insert…returning failed RLS (`can_view_asset` can't see the row being inserted) → uploader checked inline in the read policy; regression check added.
- Hard delete left files behind (Storage can't delete objects of an asset that's already gone) → files removed first, after checking Super Admin + archived.
- Project/asset pages overflowed at 375 px (grid column grew to a select's width) → `grid-cols-1`.
- PostgREST embeds needed direct `committee_id → committees` FKs; project list progress hid other committees' tasks → definer `project_progress`.

### Phase 5 files
- `supabase/migrations/20261210000000_projects_assets.sql`, `supabase/tests/rls_projects_assets.sql`, `supabase/seed.sql` (Phase 5 block).
- `src/lib/projects/{projects,queries,actions}.ts`, `src/lib/assets/{assets,queries,actions}.ts`, `src/lib/assets/assets.test.ts`.
- `src/components/projects/{project-list,project-dialog}.tsx`, `src/components/assets/{asset-grid,asset-ui,upload-dialog}.tsx`.
- `src/app/(app)/projects/{page,mine/page,shared/page,[id]/page,[id]/project-ui}.tsx`, `src/app/(app)/assets/{page,[id]/page}.tsx`.
- Modified: `src/components/shell/nav.ts`, `src/components/events/url-filters.tsx` (grid view icon, date inputs), `src/lib/database.types.ts`.

## Phase 6 — Operations, Analytics & Fest-Day Command Center (2026-12-04 → 2026-12-07)

### Features
- **Operations dashboard** (`/`): built on the existing role dashboards, not a new page. Live-events banner linking to Now & Next. Members: availability and live status, upcoming events of their committees, their projects, latest notifications (plus existing tasks, revisions, duties). Team leaders: "Away today" on each member, team duties in the next 7 days (plus existing workload, deadlines, reviews). Coordinators/heads per committee: away today, active projects, creative approvals (assets under review), incoming/outgoing open requests, team distribution, recent committee activity. Super Admin: active projects, pending project invitations, open requests, assets in review, recent activity (plus existing member/team/task/event/gap figures). Every figure is a query; dashboard queries throw on error so a failure never shows as 0.
- **Now & Next** (`/now`): NOW (running events/sessions with end times, coverage gaps, on-duty people grouped by committee and coverage area with their live On duty / Break / Off duty status and "until" time, members free right now) and NEXT (starting soon, unfilled positions, duty changes grouped by venue, pending deliverables). 2/4/8 h window; filters venue, event, committee, team, member. Refreshes with `router.refresh()` every 60 s while visible and on focus/reconnect; shows "Not live: last updated …" once data is over 3 minutes old. "Available" only lists people whose availability the viewer may see.
- **Cross-committee support requests** (`/requests`, `/requests/[id]`): title, description, from/to committee, event, project, skill, members needed, preferred deadline, priority, reference links, file attachments (≤10 MB, private bucket), instructions. Lifecycle draft → submitted → under review → accepted / partially accepted / rejected → in progress → completed, or cancelled; enforced by `set_request_status()` (a unit test parses its CASE so UI buttons can't drift). Receiving coordinators/heads review, accept/reject with a reason, suggest a deadline, assign their own members, link tasks, complete; both sides comment. "Create task" opens the normal task form pre-filled and links the new task; linking needs `can_manage_task` too. Notifications go to the other side's coordinators/heads (and the requester).
- **Brand Kit** (`/brand`): the official logo (unchanged `<Logo />`, PNG download, light/dark backgrounds) and facts read from the logo file, clearly labelled as such. Sections for logos and variations, colours (hex-validated), typography and fonts, poster/social templates, guidelines (usage, minimum size, spacing, backgrounds, incorrect usage), backgrounds and references. Nothing invented: empty sections say "not recorded yet". Super Admin and the Digital head add, edit, upload (≤25 MB incl. fonts), publish, archive and restore; content changes bump the version. Members read and download published items.
- **Analytics** (`/analytics`, coordinators/heads/Super Admin): tasks (by status, completed, overdue, deadline adherence, revisions, per committee), events (completed, positions filled capped like the planner, mandatory gaps, duties, deliverables), per-committee cards in percentages of their own work (no cross-committee output comparison), projects and assets (active/pending/completed, uploaded/approved/published, by state and category), members listed by name with counts (no scores or ranking) and skill utilisation. Filters: edition, date range, committee, team, event, project. Aggregated in SQL.
- **Reports** (`/reports`, `/reports/export`): 14 reports (directory, membership, skills, teams, task completion, overdue, workload, coverage, duties, deliverables, requests, projects, assets, contributions) with committee/team/event/date filters, CSV, Excel CSV (BOM, CRLF), print / Save as PDF. Export and page share one builder. Phone numbers never exported; CSV cells are guarded against formula injection.
- **Activity** (`/admin/audit`): one read-only feed over task activity and status history, event activity and project/asset/request activity, with user, action, record, committee, event/project link, time; filter by kind and committee; paged.
- Nav: Requests, Now & Next, Brand Kit, Analytics, Reports and Activity are live (Admin still `soon`).

### Database (forward-only; earlier migrations untouched)
- `20261211000000_operations.sql`: `support_requests`, `support_request_members`, `support_request_tasks`, `support_request_comments` (composite FKs pin members and tasks to the receiving committee and edition); `collab_activity.request_id` (history reuses the existing log); `brand_resources`; helpers `can_view_request`, `owns_request`, `handles_request`, `can_staff_request`, `can_manage_brand`; `set_request_status`, `request_task_summaries`; SECURITY INVOKER read functions `analytics_tasks`, `analytics_members`, `analytics_skills`, `analytics_events`, `analytics_collab`, `activity_feed` (they aggregate in SQL but every row passes the caller's RLS).
- **Storage:** private `requests` (10 MB; images, PDF, ZIP, text; read = request viewers, upload = either side's managers/requester) and `brand` (25 MB; images incl. SVG, PDF, ZIP, fonts; read = brand managers or edition members once published; write = brand managers). Downloads via 1-hour signed URLs.

### RLS policies
- Requests: read by Super Admin and members of the requesting committee, and of the receiving one once submitted. Team leaders+ raise them as drafts; content editable by the requesting side only while draft/submitted; status only through the function; draft delete by owners. Staffing/unlinking only by the receiving coordinators/heads; task links also need `can_manage_task`; comments by viewers.
- Brand: managers write; Super Admin hard-deletes archived items only.
- Audit: no insert/update/delete policies or grants on any activity table; `activity_feed` and analytics run as the caller.

### Verification — 2026-12-07 (local only)
- `db reset` (12 migrations + seed: 3 requests) · RLS 541/541 (new `rls_operations.sql`: 71 checks — visibility, creation, direct status writes refused, lifecycle per side, reasons, staffing and task-link permissions, summaries without task access, edit lock, comments, history, Brand Kit roles/versioning/deletion, audit immutability, analytics/feed follow RLS, storage for both buckets) · unit 55/55 (Now & Next timing, request lifecycle vs SQL, CSV) · db lint/advisors clean · tsc, ESLint, build clean.
- Browser: Super Admin (dashboard, Now & Next, all 40 routes incl. earlier phases 200 with no errors, all 14 exports; export row counts match the DB), Digital head (partial accept with note, create task from request → linked, assign/remove member, attachment upload, Brand Kit add with file → publish), SMC coordinator (analytics match DB: 8 tasks/1 completed/1 overdue; exports scoped to SMC, no phones), SMC team leader (dashboard, Now & Next showing only their committee's availability, can raise requests, analytics/reports/activity denied, export 403), SMC member (denials, export 403, another committee's request 404). Auto-refresh observed (timestamp advanced 60 s later without reload). 375 px: dashboard, Now & Next, requests, request detail, brand, analytics, reports, activity — no horizontal overflow.

### Bugs found and fixed during Phase 6
- Adding a request member/task saved but reported failure (a `.select()` ended up inside a comment) → fixed; verified in the browser.
- Dashboard "My projects" was always empty: `project_members` has no direct FK to `projects`, the embed failed silently → match ids against the loaded projects, and dashboard queries now throw instead of defaulting to [].
- Now & Next overflowed 5 px at 375 px (grid column grew to content) → `grid-cols-1` + `min-w-0`.
- A linked project the viewer isn't on showed blank → "A project you're not on".
- Attaching the first file to a Brand Kit item counted as a new version → only replacing a file bumps it.

### Phase 6 files
- `supabase/migrations/20261211000000_operations.sql`, `supabase/tests/rls_operations.sql`, `supabase/seed.sql` (Phase 6 block).
- `src/lib/requests/{requests,queries,actions}.ts` + test, `src/lib/brand/{brand,actions}.ts`, `src/lib/analytics/filters.ts`, `src/lib/reports/{reports,csv}.ts` + test, `src/lib/events/now.ts` + test.
- `src/components/requests/{request-dialog,request-actions,request-badge}.tsx`, `src/components/brand/brand-ui.tsx`, `src/components/events/auto-refresh.tsx`, `src/components/reports-print.tsx`.
- `src/app/(app)/{now,requests,requests/[id],brand,analytics,reports,admin/audit}/page.tsx`, `src/app/(app)/reports/export/route.ts`.
- Modified: `src/app/(app)/page.tsx` (dashboard), `src/app/(app)/tasks/{task-form.tsx,new/page.tsx}` and `src/lib/tasks/actions.ts` (create task from a request), `src/lib/projects/projects.ts` (activity labels), `src/components/shell/nav.ts`, `src/components/events/url-filters.tsx` (date titles), `src/app/globals.css` + `src/app/(app)/layout.tsx` (print styles), `src/lib/database.types.ts`.

## Production readiness — 2026-12-07 (local only, nothing deployed)

- **Security audit**: auth routes (no open redirects; `/auth/*` always land on `/`), RLS + role helpers, storage buckets (size/MIME limits, private buckets with 1-hour signed URLs), server actions (session + RLS bound), cross-committee/edition isolation (composite FKs + 548 RLS checks), env (only Supabase URL + publishable key in the app; no secrets in git history), exports (`no-store`, no phone numbers).
- **Found and fixed**: sign-up was open to any email (an outsider got an empty account). Simply disabling sign-ups would block invitees, who are created by magic-link sign-up, so migration 13 adds a `before_user_created` hook that admits only emails with a live invite (open until the first Super Admin exists). The login page now says "invite-only" instead of "couldn't send".
- **Hardening**: static CSP + HSTS, nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy, COOP; `poweredByHeader: false` (`next.config.ts`). Nonce CSP isn't possible with Cache Components / partial prerendering, so `script-src` keeps `'unsafe-inline'` (`shortcut:` comment).
- **Verified**: hook via local Auth API (uninvited 403, invited/existing OK) and login UI; production build at :3001: CSP blocks foreign fetch/img/frame and eval, allows Supabase; Brand Kit upload + signed download; main pages with no CSP violations; 14 exports 200 + `no-store`. RLS 548/548, unit 55/55, db lint/advisors, tsc, ESLint, build clean.
- **Docs**: `docs/PRODUCTION_RUNBOOK.md` (Supabase, Auth, SMTP, hook, migrations, Vercel, domain, first admin, checks, backups, rollback).
- **Files**: `next.config.ts`, `supabase/migrations/20261212000000_signup_gate.sql`, `supabase/tests/rls_signup_gate.sql`, `supabase/config.jsonc` (hook on), `src/app/login/{actions.ts,page.tsx}`, `src/lib/database.types.ts`, `.claude/launch.json` (`prod` preview on :3001), docs.

## Auth architecture (layers)

1. **Proxy** (`src/proxy.ts`): refreshes the session cookie and redirects signed-out visitors. Convenience only, not the security boundary.
2. **Server-side check** (`getSession` in `src/lib/auth.ts`): `auth.getUser()` validated with the Auth server on every app render; uninvited users → `/no-access`; not-yet-onboarded members → `/onboarding`. Server actions re-derive the user; they never trust client-sent ids for ownership.
3. **Postgres RLS**: the real boundary. Every query runs as the user; helpers enforce committee/role scope.

Only `NEXT_PUBLIC_SUPABASE_URL` and the publishable key reach the browser. No service-role key is used anywhere in the app.

## Known limitations / open items

- **Google sign-in** needs an OAuth client (see README). Not tested end-to-end.
- **Phone visibility** is still stricter than the permission matrix: only self, coordinators and heads of the person's committee, and super admin can see it. This was kept deliberately in Phase 1, per instruction not to weaken it.
- **Domain restriction** is enforced at sign-in only; a session created before the setting changed stays valid until it expires. Also, a non-college user could still create an auth account by calling Supabase directly. They get no data (RLS), but to block it fully, enable a Supabase "before user created" hook or disable open sign-ups when going to production.
- **Session cookies** are readable by page scripts (a `@supabase/ssr` design requirement for the browser client). Keep XSS hygiene; add a CSP before production.
- **Old PKCE verifier cookies** pile up after repeated sign-in attempts; harmless, they expire.
- **Invite emails need production SMTP**: locally they land in Mailpit. Supabase's built-in mailer is rate-limited (a few emails per hour), so configure SMTP before inviting a whole committee. The production Site URL must also be set, because email links are built from it.
- **Storage buckets are public-read**: avatar and portfolio image URLs are unguessable but not secret. Uploads are limited to the owner's folder, to JPG/PNG/WebP, and to 2 MB (avatars) or 5 MB (portfolio images).
- **Directory scale**: the directory loads the whole edition and filters in memory (marked `shortcut:` in `src/lib/people/queries.ts`). That's fine for hundreds of members; move it to SQL if it grows to thousands.
- **Task lists** load the whole edition's tasks and filter in memory (marked `shortcut:` in `src/lib/tasks/queries.ts`). Fine for a fest's few hundred tasks; move to SQL paging if it grows.
- **Reminders** run in-app only (every 15 min via `pg_cron`); no email or push yet. Notifications have no realtime push; the badge refreshes on navigation.
- **Event planners are keyed by committee slug** (`smc` content schedule, `digital` creative columns, `media` equipment) in `src/lib/events/constants.ts`. A new committee gets requirements, duties and deliverables but no specialised planner until it's added there.
- **Drafts are visible to the whole edition** (like every event); only managers can change them.
- **Event lists, duties and the calendar** load the whole edition and filter in memory (marked `shortcut:` in `src/lib/events/queries.ts`). Fine for a fest's few hundred events and duties.
- **Equipment** is planning only: there's no check-out/return flow or college inventory module.
- **Event posters** are public-read like other images; anyone with the URL can view them.
- **Availability** (Phase 4): there are no recurring weekly class slots (blocks are one-off date ranges); no QR check-in at the committee desk; the directory has an availability column but no availability filter; shifts don't feed clash detection (only blocks do); live status has no "now & next" fest-day board yet (§9.4). The page loads the whole edition (`shortcut:` in `src/lib/availability/queries.ts`).
- **Projects & assets** (Phase 5): uploads are capped at 50 MB with no resumable upload, so raw/long video must be a Drive link; collections are flat (no nesting); the project list loads the edition's projects in memory (`shortcut:` in `src/lib/projects/queries.ts`); a version-record failure after a successful upload can leave an unreferenced file (`shortcut:` in `upload-dialog.tsx`); team leaders have no special asset rights beyond being a contributor/uploader; no bulk download or zip export.
- **Workload page at 375 px** overflows horizontally by about 65 px because of its table (this predates Phase 4).
- **Recurring tasks, subtasks, time tracking and task templates** were not in scope.
- Calendar shows deadlines only (no start-to-deadline spans).
- Taxonomy deletes are Super Admin-only at the DB level and have no UI; deactivate instead.
- A deactivated membership keeps its team rows (hidden from rosters and counts), so reactivating restores them.
- No remote/production Supabase project exists yet.
- Open product questions from ARCHITECTURE.md §19 (college domain, fest dates, headcounts, existing sub-teams) still unanswered.

- **Phase 6:** request attachments are files ≤10 MB (big files as reference links); Print / Save as PDF covers the first 300 rows (CSV has all); the Brand Kit is shared across editions; Brand Kit edits keep version number and editor but no per-change log; analytics' team/event/project filters apply to tasks only; non-Super-Admin analytics/reports are limited to committees the viewer coordinates; Now & Next refreshes by polling (60 s), not realtime; the activity feed filters by committee after fetching a page, so a page can show fewer than 50 rows.

## Local dev quick reference

```bash
npx supabase start        # Docker must be running
npm run dev               # http://localhost:3000
npm run test:rls          # RLS tests (on a freshly reset local DB)
npm test                  # unit tests
```

Seeded logins (local only, sign in by email link via Mailpit): `admin@example.com` (Super Admin), `rohan.kamath@example.com` (Media head), `ishaan.prabhu@example.com` (Media coordinator), `meera.pai@example.com` (SMC team leader), `nikhil.bhat@example.com` (member). Pending invite to try onboarding: `priya.new@example.com`.

Mailpit (sign-in emails): http://127.0.0.1:54324 · Studio: http://127.0.0.1:54323

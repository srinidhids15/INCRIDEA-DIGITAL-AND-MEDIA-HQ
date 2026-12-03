# Incridea Digital & Media HQ — Product & Architecture

Status: **Draft v1 — awaiting approval. No application code written yet.**
Date: 2026-12-04

---

## 0. How the three committees actually work (the model this is built on)

During a college fest the three committees behave like one small in-house agency with three desks:

| Committee | What they produce | Where their work goes |
|---|---|---|
| **Social Media (SMC)** | Posts, reels, stories, captions, countdowns, live updates, collabs | Instagram, YouTube Shorts, LinkedIn, X, WhatsApp channel |
| **Media** | Photos, video, aftermovie, interviews, live coverage, drone | Raw → edited → handed to SMC / Digital / archive |
| **Digital** | Posters, creatives, website updates, banners, standees, certificates, merch designs, brand assets | Print vendors, website, SMC |

Three facts drive the whole design:

1. **Work flows between committees.** Media shoots → Media edits → SMC posts. Digital designs a poster → SMC posts it → print goes to the vendor. Almost every deliverable crosses a committee boundary, so cross-committee requests are a first-class feature, not an afterthought.
2. **The fest has two very different phases.** *Pre-fest* (6–10 weeks) is planning, design and promotion with deadlines in days. *Fest days* (3 days) are live: 40+ events in parallel, deadlines in minutes, people moving between venues. The app needs a calm planning mode and a fast "live" mode.
3. **Everything public needs sign-off.** Wrong dates, misspelled sponsor names or an unapproved photo on the official handle are the real failures. Approvals are mandatory for anything public-facing.

---

## 1. Product Requirements Document (PRD)

### 1.1 Problem
Today the committees run on WhatsApp groups, Google Sheets and memory. Heads don't know who can edit in After Effects, who is free at 4 pm on Day 2, which posts are waiting for approval, or whether every event got covered. Knowledge is lost every year when the batch graduates.

### 1.2 Goals
- One place to see **who we have** (members, skills, software, equipment, availability).
- One place to see **what needs doing** (tasks, requests, deadlines, approvals) and **whether it's on track**.
- **Guaranteed event coverage**: every event has an assigned crew and its deliverables are tracked to "posted".
- **Carry knowledge across editions**: next year's heads start with history, templates and a skills database.

### 1.3 Non-goals (v1)
- Not a file host. Raw footage and design files stay in Google Drive; the app stores links. (Supabase storage is too small/expensive for video.)
- Not a social-media scheduler. We track what is scheduled/posted; posting itself stays in Meta Business Suite.
- Not a chat app. Short comments on tasks only; WhatsApp stays for chat (we deep-link to it).
- Not the public Incridea website or participant registration.

### 1.4 Users & roles
See §3 for the full permission matrix.

| Role | Scope | Typical person |
|---|---|---|
| Super Admin | Everything, all editions | Fest convenor / tech lead |
| Committee Head (SMC / Media / Digital) | Own committee, can see others | 1–2 per committee |
| Committee Coordinator | Own committee, operational | 2–4 per committee |
| Team Leader | Own team inside a committee | e.g. "Reels team", "Photo team" |
| Committee Member | Own work + team visibility | 15–60 per committee |

### 1.5 Success metrics
- 100 % of events have a coverage plan 48 h before the fest.
- 0 public posts without a recorded approval.
- Median approval turnaround < 4 h pre-fest, < 30 min on fest days.
- Heads can answer "who is free and can edit reels right now?" in < 10 seconds.

### 1.6 Constraints
- ~150–250 users per edition, mostly on phones during the fest → **mobile-first PWA**, works on poor campus Wi-Fi.
- Student-run, near-zero budget → Supabase free/Pro tier + Vercel hobby/Pro.
- Handover every year → data model keyed by **edition**; committees and roles are data, not hard-coded.

---

## 2. Module breakdown

| # | Module | What it does | Priority |
|---|---|---|---|
| M1 | **Auth & Onboarding** | College-email sign-in (Google OAuth or magic link), invite links per committee/role, profile completion gate | MVP |
| M2 | **Member Directory** | Searchable/filterable list of all members; profile pages; filter by committee, team, skill, software, year, availability | MVP |
| M3 | **Skills & Software** | Skill taxonomy, self-rated proficiency, head-verified badges, portfolio links per skill | MVP |
| M4 | **Teams** | Sub-teams inside a committee with a Team Leader | MVP |
| M5 | **Tasks** | Create/assign tasks, board + list + calendar views, subtasks, dependencies, comments, templates | MVP |
| M6 | **Submissions & Approvals** | Submit a link/version, review queue, approve / request changes, version history | MVP |
| M7 | **Cross-committee Requests** | One committee asks another for work; accepted requests become tasks | MVP |
| M8 | **Events & Coverage** | Fest event list (imported from CSV), coverage plan per event, crew assignment, shot list, deliverables, coverage status | MVP |
| M9 | **Availability** | Unavailable blocks (exams, classes, travel), fest-day shifts, live duty status | MVP |
| M10 | **Dashboards** | Personal "My work", committee head dashboard, super-admin overview, charts | MVP (basic) → v1.1 (charts) |
| M11 | **Notifications** | In-app inbox + email digest; deadline reminders | MVP (in-app) → v1.1 (email) |
| M12 | **Announcements** | Pinned notices per committee or global | v1.1 |
| M13 | **Content Calendar** | SMC's planned/scheduled/posted content per platform, linked to tasks | v1.1 |
| M14 | **Equipment** | Cameras, lenses, drones, mics (club-owned + member-owned); booking & check-out | v1.1 |
| M15 | **Live / Fest-Day Mode** | "Now & next" board: events running now, crews on site, overdue items, duty check-in | v1.2 |
| M16 | **Sponsor Deliverables** | Contracted sponsor obligations (logo on posters, # of posts, mentions in aftermovie) tracked to done | v1.2 |
| M17 | **Asset Library** | All approved final deliverables (links) searchable by event/type — becomes the archive | v1.2 |
| M18 | **Reports & Archive** | Edition close-out: contribution report per member, certificates data, CSV exports, roll-over to next edition | v1.2 |
| M19 | **Admin & Settings** | Editions, committees, roles, skill taxonomy, task types, approval rules, audit log | MVP (minimal) |

---

## 3. User permission matrix

Legend: **A** = all · **C** = own committee · **T** = own team · **O** = own records only · **R** = read-only · — = none

| Capability | Super Admin | Committee Head | Coordinator | Team Leader | Member |
|---|---|---|---|---|---|
| Manage editions, committees, global settings | A | — | — | — | — |
| Assign Head role | A | — | — | — | — |
| Invite members / assign Coordinator, TL, Member roles | A | C | C (Member only) | — | — |
| Create / edit teams | A | C | C | — | — |
| Edit any member profile | A | C | — | — | O |
| View member directory (contact info) | A | A | A | A | A |
| View phone numbers | A | A | A | C | T |
| Verify skills | A | C | C | T | — |
| Create tasks | A | C | C | T | O (personal) |
| Assign tasks | A | C | C | T | — |
| Change task status | A | C | C | T | O (assigned) |
| Delete tasks | A | C | — | — | — |
| Submit work | A | C | C | T | O (assigned) |
| Approve — internal work | A | C | C | T | — |
| Approve — public-facing content (posts, posters, website) | A | C | — | — | — |
| Raise cross-committee request | A | C | C | T | — |
| Accept / decline incoming request | A | C | C | — | — |
| Manage events & coverage plans | A | C (Media/SMC) | C | R | R |
| Assign coverage crew | A | C | C | T | — |
| Mark own availability / duty check-in | A | A | A | A | O |
| View others' availability | A | A | A | C | T |
| Manage equipment & approve bookings | A | C (owning committee) | C | — | — |
| Book equipment | A | A | A | A | A |
| Post announcements | A | C | C | — | — |
| View dashboards | A (all) | A (all committees, read) | C | T | O |
| View audit log | A | C | — | — | — |
| Export data / close edition | A | C (export only) | — | — | — |

Design notes:
- Heads can **see** other committees' boards (collaboration needs it) but only **edit** their own.
- Permissions are **per membership, per edition**. A person can be a Member in Media and a Team Leader in SMC in the same year; next year they may be Head.
- Enforced twice: UI hides what you can't do, **Postgres Row-Level Security enforces it** (the UI is never trusted).

---

## 4. Data collected from each member

Collected at onboarding (required ★) or later (optional).

**Identity**
- ★ Full name, ★ college email (login), ★ USN / roll number, ★ phone, WhatsApp (if different), profile photo
- ★ Department/branch, ★ year of study, section
- Pronouns (optional), date of birth (optional — for birthday shout-outs only)

**Committee**
- ★ Committee(s) and role (set by invite, not self-selected)
- Team, joined date, previous Incridea editions worked + role

**Skills & tools** (see §5)
- ★ At least 3 skills with proficiency
- Software with proficiency
- Portfolio links: Instagram, Behance, Dribbble, YouTube, GitHub, personal site, Drive folder

**Resources**
- Own equipment: camera body, lenses, gimbal, drone, mic, laptop spec (relevant for editors: can they render 4K?)
- Has two-wheeler / can travel off-campus for shoots (optional)

**Availability**
- Exam / internal-assessment dates, regular class-free slots, home-travel dates
- Fest-day preferences: preferred day(s) / shift, willing to work late nights

**Emergency & ops**
- Emergency contact name + phone (visible to Heads and Super Admin only)
- T-shirt size (merch/crew tees), dietary preference (for crew food on fest days)

**Privacy rules:** phone and emergency contact are visible only per the matrix above; DOB and dietary info are visible to Heads only. Members can see and edit everything about themselves.

---

## 5. Skills & software taxonomy

Two-level: **Category → Skill**. Skills and software are the same table with a `kind` column, so filters and "find someone who…" work identically for both. Admins can add items; nothing is hard-coded.

### Skills (kind = `skill`)
| Category | Skills |
|---|---|
| Photography | Event, Portrait, Stage/Concert, Product, Candid/Street, Drone/Aerial |
| Videography | Event coverage, Cinematic, Interviews, Live streaming, Gimbal work, Drone |
| Post-production | Video editing, Colour grading, Motion graphics, Sound design, Photo editing/retouching, VFX |
| Design | Social creatives, Posters/print, Typography, Branding, Illustration, UI/UX, 3D, Merch design |
| Social & Content | Copywriting/captions, Reels concepting, Trend research, Community management, Analytics, Hosting/anchoring on camera |
| Digital / Web | Frontend, Backend, Web maintenance (CMS), SEO |
| Ops | Vendor coordination, Print production, Scheduling/planning |

### Software (kind = `software`)
| Category | Software |
|---|---|
| Design | Photoshop, Illustrator, InDesign, Figma, Canva, Affinity, CorelDRAW, Procreate |
| Video | Premiere Pro, After Effects, DaVinci Resolve, Final Cut Pro, CapCut, VN, Filmora |
| Photo | Lightroom, Lightroom Mobile, Capture One, Snapseed |
| 3D / Motion | Blender, Cinema 4D, Spline |
| Audio | Audition, Audacity, FL Studio |
| Web | Next.js/React, WordPress, Webflow, Git |
| Live | OBS, vMix, StreamYard |

### Proficiency scale (same for both)
1 **Learning** — has used it, needs guidance
2 **Working** — can deliver routine tasks alone
3 **Strong** — fast, handles complex work, can review others
4 **Expert** — go-to person, can train others

Self-rated, plus **verified** flag set by a TL/Coordinator/Head (with who + when). Filters can say "Premiere Pro ≥ Strong, verified only".

---

## 6. Task assignment

### 6.1 Task anatomy
Title · description · **type** (Poster, Reel, Post, Story, Photo set, Video edit, Aftermovie, Website update, Print, Copy, Other — admin-editable) · committee · team · assignee(s) with one **primary** · reviewer · priority (Urgent / High / Normal / Low) · due date-time · linked event · linked request · subtasks · dependencies ("blocked by") · checklist · reference links · estimated effort (S/M/L) · **review level** (none / team leader / head).

### 6.2 Status flow
```
Backlog → To do → In progress → In review ─┬→ Approved → Done (or Published)
                       ▲                    └→ Changes requested ─┐
                       └──────────────────────────────────────────┘
Any state → Blocked (flag, with reason) · Any state → Cancelled
```
- "Published" only for public-facing types; it records the live URL.
- "In review" happens automatically when a submission is added.

### 6.3 Assignment rules
- Heads/Coordinators assign anyone in their committee; Team Leaders assign within their team.
- **Assignee picker shows fit, not just names**: for each candidate it shows matching skills/software, availability at the due time, and current open-task load. Sorted by best fit. (No auto-assignment in v1 — humans decide; the app informs.)
- Members can **self-claim** tasks a lead marks as "open for claiming".
- **Templates**: a task template creates a bundle, e.g. "Event coverage pack" = photo set + 30-sec reel + 3 stories + highlight post, with relative deadlines (event end + 2 h, + 6 h, + 24 h).

### 6.4 Views
Board (Kanban by status) · List (sortable table, bulk edit) · Calendar (by due date) · My Tasks · Filters saved as views.

---

## 7. How heads monitor their teams

**Committee Head dashboard**
- Top row (4 numbers only): Overdue · Due in 48 h · Waiting for my approval · Blocked.
- **Workload table**: each member → open tasks, overdue, completed this week, availability today. Spot overload and idle people.
- **Approval queue** sorted by due time.
- **Deadline timeline**: next 14 days.
- **Incoming requests** from other committees awaiting accept/decline.
- **Coverage readiness**: events without a full crew.
- Charts (Recharts, minimal): tasks completed per week, on-time %, approval turnaround.

**Signals, not surveillance**: no time tracking, no screenshots. The goal is spotting blocked or overloaded people early.

**Team Leader** sees the same layout scoped to their team. **Super Admin** sees one row per committee with the same metrics side by side.

---

## 8. Cross-committee collaboration

### 8.1 Requests
A **Request** is "Committee A needs X from Committee B by time T."

```
SMC raises: "Need 15-sec teaser of Robo Wars, by Fri 6 pm"
  → appears in Media's inbox
  → Media Head/Coordinator: Accept (→ creates task in Media, linked) | Decline (reason) | Counter (new date)
  → Media task progresses → submission approved
  → Request auto-marks Delivered, SMC is notified with the final link
  → SMC's own dependent task ("Post Robo Wars teaser") unblocks
```

### 8.2 Other collaboration
- **Shared visibility**: all committees can view each other's boards and the content calendar (read-only).
- **Linked tasks across committees** via dependencies — the post task in SMC is "blocked by" the edit task in Media.
- **Joint events**: one coverage plan can have crew from Media and SMC (on-ground stories) simultaneously.
- **Global announcements** and a shared **Brand Kit** page (logo, colours, fonts, templates) so all three produce consistent work.

---

## 9. Event coverage

### 9.1 Setup
Super Admin/Heads import the fest schedule (CSV: event name, category, venue, day, start, end, organiser contact). Each event gets a **priority**: Flagship (pronite, major technical events), Standard, Low (small informal events).

### 9.2 Coverage plan (one per event)
- **Crew** with roles: Photographer, Videographer, Reels/Stories (SMC), Drone, Writer, Crew lead; each with call time.
- **Shot list / brief**: must-have shots (winners, chief guest, crowd), sponsor branding to capture.
- **Deliverables**: generated from a template by priority (Flagship → full pack; Low → photos only). Each deliverable is a task.
- **Equipment** booked against the event.
- **Status**: Unplanned → Crew assigned → Briefed → Covering (live) → Raw uploaded → Edited → Posted.

### 9.3 Clash detection
When assigning crew, the app warns if the person is (a) on another event at overlapping time, (b) marked unavailable, (c) already carrying N deliverables due that day, or (d) needs equipment already booked.

### 9.4 Fest-day view
"Now & next" board: events running now and in the next 2 h, crew per event with duty status, raw-upload status, overdue deliverables. Designed for a phone in one hand.

---

## 10. Deadlines & approvals

### 10.1 Deadlines
- Every task has a due **date-time** (not just date — fest work is measured in hours).
- Reminders: 24 h before, 2 h before, at due time, and daily overdue nudge to assignee + reviewer.
- **Hard vs soft**: hard deadlines (print vendor cut-off, sponsor commitment) are flagged and can't be extended by the assignee; soft ones can be extended with a reason (logged).
- Dependencies shift: if a blocking task slips, dependent tasks show "at risk".

### 10.2 Approvals
- A **submission** = link(s) to Drive/Figma/YouTube + note + version number. Every resubmit is a new version; history is kept.
- **Review level** per task (default set by task type, admin-editable):
  - Internal work (raw photos, drafts) → Team Leader
  - Public-facing (posts, posters, website, print) → Committee Head
  - Sponsor-related or official announcements → Head + Super Admin (two-step)
- Reviewer decisions: **Approve** · **Request changes** (comment required) · **Reject**.
- Approval checklist for public content: dates/times correct, names & sponsor logos correct, brand guidelines followed, caption proofread.
- Delegation: a Head can set a deputy (Coordinator) as approver while away.
- Every decision is in the audit log; "0 posts without approval" is measurable.

---

## 11. Availability

Three layers, from cheapest to most precise:

1. **Unavailability blocks** (pre-fest): member adds "Exams 10–15 Jan", "Home 20–22 Jan". Default assumption = available.
2. **Fest-day shifts**: Heads publish shifts per day (e.g. Day 1 Morning 8–2, Evening 2–8, Night 8–late); members pick preferred shifts; heads confirm.
3. **Live duty status** (fest days): one-tap *On duty / Break / Off duty*, optionally with current venue. Optional QR check-in at the committee desk.

Shown as: an availability column in the directory, a team availability grid (people × days), and inside the assignee picker and clash detection.

---

## 12. Additional features I recommend (things you may have missed)

| Feature | Why it matters during Incridea |
|---|---|
| **Sponsor deliverables tracker** | Sponsors pay for specific visibility. Missing one is a real money/relationship problem. Track each obligation to proof (post URL, photo). |
| **Brand Kit page** | Logo files, colours, fonts, Canva/Figma templates, do/don't — stops off-brand posts from 150 people. |
| **Equipment checkout** | Club cameras and batteries go missing during the fest. Who has it, when it's back, condition on return. |
| **Assignee "fit" suggestions** | Skill + availability + workload at a glance makes fair, fast assignment possible. |
| **Task templates & coverage packs** | One click creates 6 standard deliverables per event. Saves heads hours. |
| **Photo/video credits** | Record who shot/edited each deliverable → auto-generate credit line for captions; motivates members. |
| **Content calendar** | SMC sees the whole posting plan; avoids two posts at once and dead days. |
| **Contribution report & certificates** | At close, each member's completed work feeds certificates/LORs objectively. |
| **Edition roll-over** | Clone committees, teams, templates and skill taxonomy into next year; carry members who continue. |
| **Mobile PWA + "Add to home screen"** | Fest is run from phones. Push notifications on Android. |
| **WhatsApp deep links** | Tap a name → WhatsApp chat. Meets people where they already are. |
| **Calendar feed (.ics)** | My deadlines and shifts in Google Calendar. |
| **Global search (⌘K)** | Jump to any member, task, event. |
| **Audit log** | Who approved what, who changed deadlines. Settles disputes. |
| **Incident / issue log (fest days)** | "Drone battery dead at Main Stage", "wrong poster printed" → quick log, assigned, resolved. |
| **Post-fest retrospective** | Structured what-went-well/what-to-fix per committee, saved for next year's heads. |

Deliberately **not** recommended for v1: leaderboards/gamification (can create unhealthy pressure), AI auto-assignment, in-app chat, built-in file hosting.

---

## 13. Technology stack

| Layer | Choice | Note |
|---|---|---|
| Framework | **Next.js 15 (App Router) + TypeScript** | Server Components for reads, Server Actions for writes. No separate API layer needed. |
| UI | **Tailwind CSS + shadcn/ui + Lucide** | As suggested. |
| Charts | **Recharts** | As suggested. |
| DB / Auth / Realtime | **Supabase** (Postgres, Auth, Realtime, Storage for avatars only) | As suggested. |
| Authorization | **Postgres Row-Level Security** + a few SQL helper functions | Single source of truth for permissions. |
| Forms / validation | **react-hook-form + zod** | zod schemas shared by forms and server actions. |
| Tables | **TanStack Table** (via shadcn data-table) | Directory, task list. |
| Dates | **date-fns** (+ `date-fns-tz`, all times stored UTC, shown in Asia/Kolkata) | |
| Email | **Resend** (v1.1) | Reminders and digests. |
| Migrations / types | **Supabase CLI** migrations + generated TS types | No ORM — one less layer; RLS works best with supabase-js. |
| Hosting | **Vercel** + Supabase | |
| PWA | `next-pwa`-style manifest + service worker (v1.2) | |

Only real deviation from your list: **no ORM** and **RLS for permissions** — both reduce code and keep security in the database.

---

## 14. Database architecture

### 14.1 Principles
- **Edition-scoped**: anything that belongs to one year has `edition_id`. Committees, skills, people persist across editions.
- **Committees and roles are rows, not enums** → adding a 4th committee (e.g. "Design" or "PR") is an insert, not a migration.
- **Membership is the unit of permission**: `(profile, edition, committee, role, team)`.
- UUID primary keys, `created_at`/`updated_at` everywhere, soft-delete via `archived_at` where useful.
- All timestamps `timestamptz` (UTC).

### 14.2 Tables

**Core / org**
| Table | Key columns |
|---|---|
| `editions` | id, name ("Incridea 2027"), year, starts_on, ends_on, is_active (only one true) |
| `committees` | id, slug (`smc`, `media`, `digital`), name, short_name, colour_token, is_active |
| `edition_committees` | edition_id, committee_id — which committees exist in which edition |
| `profiles` | id (= auth.users.id), full_name, email, usn, phone, whatsapp, department, year_of_study, section, avatar_url, links jsonb (instagram, behance…), tshirt_size, dietary, emergency_name, emergency_phone, is_super_admin, onboarded_at |
| `memberships` | id, profile_id, edition_id, committee_id, role (`head` / `coordinator` / `team_leader` / `member`), team_id null, status (`active`/`inactive`), joined_on — unique(profile_id, edition_id, committee_id) |
| `teams` | id, edition_id, committee_id, name, description, lead_membership_id |
| `invites` | id, email, edition_id, committee_id, role, team_id, token, invited_by, expires_at, accepted_at |

**Skills**
| Table | Key columns |
|---|---|
| `skill_categories` | id, name, kind (`skill`/`software`), sort_order |
| `skills` | id, category_id, name, is_active |
| `member_skills` | profile_id, skill_id, proficiency (1–4), portfolio_url, verified_by (profile_id), verified_at — pk(profile_id, skill_id) |

**Work**
| Table | Key columns |
|---|---|
| `task_types` | id, name, default_review_level, is_public_facing, icon |
| `tasks` | id, edition_id, committee_id, team_id, type_id, title, description, status, priority, due_at, is_hard_deadline, review_level, reviewer_membership_id, event_id null, request_id null, parent_task_id null, is_claimable, effort, published_url, created_by, completed_at |
| `task_assignees` | task_id, membership_id, is_primary |
| `task_dependencies` | task_id, depends_on_task_id |
| `task_comments` | id, task_id, author_id, body, created_at |
| `task_templates` | id, committee_id, name, items jsonb (title, type, offset_hours, review_level) |
| `submissions` | id, task_id, version, links jsonb, note, submitted_by, submitted_at |
| `reviews` | id, submission_id, reviewer_id, step (1/2), decision (`approved`/`changes_requested`/`rejected`), comment, decided_at |
| `requests` | id, edition_id, from_committee_id, to_committee_id, title, brief, needed_by, status (`open`/`accepted`/`declined`/`delivered`/`cancelled`), decline_reason, raised_by, handled_by, task_id null |

**Events & coverage**
| Table | Key columns |
|---|---|
| `events` | id, edition_id, name, category, venue, day, starts_at, ends_at, priority (`flagship`/`standard`/`low`), organiser_name, organiser_phone |
| `coverage_plans` | id, event_id (unique), status, brief, shot_list jsonb, lead_membership_id |
| `coverage_crew` | coverage_plan_id, membership_id, crew_role, call_at |
| *(deliverables = `tasks` with `event_id` set — no separate table)* | |

**Availability**
| Table | Key columns |
|---|---|
| `unavailability` | id, profile_id, starts_at, ends_at, reason (`exam`/`class`/`travel`/`other`), note |
| `shifts` | id, edition_id, committee_id, label, starts_at, ends_at, capacity |
| `shift_signups` | shift_id, membership_id, status (`preferred`/`confirmed`) |
| `duty_status` | membership_id (pk), status (`on_duty`/`break`/`off`), venue, updated_at |

**Resources & content (v1.1+)**
| Table | Key columns |
|---|---|
| `equipment` | id, name, category, serial, owner_committee_id null, owner_profile_id null, condition, notes |
| `equipment_bookings` | id, equipment_id, membership_id, event_id null, starts_at, ends_at, status (`requested`/`approved`/`out`/`returned`), return_condition |
| `content_posts` | id, edition_id, task_id, platform, planned_at, status (`planned`/`scheduled`/`posted`), post_url |
| `sponsors` | id, edition_id, name, tier |
| `sponsor_deliverables` | id, sponsor_id, description, due_at, task_id null, proof_url, status |

**Comms & system**
| Table | Key columns |
|---|---|
| `announcements` | id, edition_id, committee_id null (= global), title, body, pinned, created_by |
| `notifications` | id, profile_id, kind, title, link, payload jsonb, read_at, created_at |
| `activity_log` | id, actor_id, action, entity_type, entity_id, changes jsonb, created_at (written by triggers) |

### 14.3 Permission helpers (SQL, used by RLS)
- `is_super_admin()` → bool
- `my_role(committee_id, edition_id)` → role or null
- `has_role_at_least(committee_id, edition_id, role)` → bool (role order: member < team_leader < coordinator < head)
- `leads_team(team_id)` → bool

RLS policies are written once per table with these helpers, e.g. tasks: *select* if member of any committee in the active edition; *update* if super admin, or role ≥ coordinator in the task's committee, or team leader of the task's team, or an assignee (status/submission only, enforced via a narrow server action + column check).

### 14.4 Key indexes
`memberships(edition_id, committee_id)`, `tasks(committee_id, status, due_at)`, `task_assignees(membership_id)`, `events(edition_id, starts_at)`, `unavailability(profile_id, starts_at, ends_at)`, `notifications(profile_id, read_at)`, `member_skills(skill_id, proficiency)`.

---

## 15. Entity relationship diagram

```mermaid
erDiagram
  EDITIONS ||--o{ EDITION_COMMITTEES : has
  COMMITTEES ||--o{ EDITION_COMMITTEES : runs_in
  PROFILES ||--o{ MEMBERSHIPS : holds
  EDITIONS ||--o{ MEMBERSHIPS : scopes
  COMMITTEES ||--o{ MEMBERSHIPS : contains
  COMMITTEES ||--o{ TEAMS : has
  TEAMS ||--o{ MEMBERSHIPS : groups
  PROFILES ||--o{ MEMBER_SKILLS : has
  SKILLS ||--o{ MEMBER_SKILLS : rated_in
  SKILL_CATEGORIES ||--o{ SKILLS : groups

  COMMITTEES ||--o{ TASKS : owns
  TASK_TYPES ||--o{ TASKS : types
  TASKS ||--o{ TASK_ASSIGNEES : assigned
  MEMBERSHIPS ||--o{ TASK_ASSIGNEES : works_on
  TASKS ||--o{ TASK_DEPENDENCIES : blocks
  TASKS ||--o{ TASKS : subtasks
  TASKS ||--o{ TASK_COMMENTS : has
  TASKS ||--o{ SUBMISSIONS : receives
  SUBMISSIONS ||--o{ REVIEWS : reviewed_by
  REQUESTS |o--o| TASKS : becomes
  COMMITTEES ||--o{ REQUESTS : raises_or_receives

  EDITIONS ||--o{ EVENTS : schedules
  EVENTS ||--|| COVERAGE_PLANS : has
  COVERAGE_PLANS ||--o{ COVERAGE_CREW : staffs
  MEMBERSHIPS ||--o{ COVERAGE_CREW : serves
  EVENTS ||--o{ TASKS : deliverables

  PROFILES ||--o{ UNAVAILABILITY : marks
  SHIFTS ||--o{ SHIFT_SIGNUPS : filled_by
  MEMBERSHIPS ||--o{ SHIFT_SIGNUPS : signs
  MEMBERSHIPS ||--o| DUTY_STATUS : reports

  EQUIPMENT ||--o{ EQUIPMENT_BOOKINGS : booked
  MEMBERSHIPS ||--o{ EQUIPMENT_BOOKINGS : borrows
  SPONSORS ||--o{ SPONSOR_DELIVERABLES : obliges
  SPONSOR_DELIVERABLES |o--o| TASKS : fulfilled_by
  TASKS ||--o{ CONTENT_POSTS : published_as

  PROFILES ||--o{ NOTIFICATIONS : receives
  PROFILES ||--o{ ACTIVITY_LOG : acts
```

---

## 16. Pages & navigation

### 16.1 Layout
Left sidebar (collapsible; bottom tab bar on mobile) · top bar with edition switcher, ⌘K search, notifications bell, avatar menu · content area max-width for reading, full-width for boards.

**Sidebar**
```
[Incridea logo]
Digital & Media HQ
───────────────
Home                 (role-aware dashboard)
My Work              (my tasks, my reviews, my shifts)
Inbox                (notifications + incoming requests)
───────────────
Tasks                (board / list / calendar)
Requests
Events & Coverage
Content Calendar     (v1.1)
Live                 (fest days only, v1.2)
───────────────
People               (directory)
Teams
Availability
Equipment            (v1.1)
───────────────
Committees ▸ SMC / Media / Digital  (committee home pages)
───────────────
Brand Kit
Reports              (heads+)
Admin                (super admin)
Settings / Profile
```

### 16.2 Routes
```
/login                         logo + "Continue with Google" / magic link
/onboarding                    profile → skills → availability (3 steps)
/                              dashboard (member / TL / head / admin variants)
/my-work
/inbox
/tasks?view=board|list|calendar&committee=&team=&assignee=
/tasks/[id]                    side sheet over the list, also direct URL
/requests  /requests/[id]
/events  /events/[id]          event + coverage plan + deliverables
/content                       content calendar
/live                          fest-day board
/people  /people/[id]
/teams  /teams/[id]
/availability                  grid (people × days) + shifts
/equipment  /equipment/[id]
/committees/[slug]             committee overview, members, board shortcut
/brand
/reports
/admin/editions | committees | roles | skills | task-types | templates | audit
/settings/profile | notifications
```

### 16.3 Design system
- **Neutral base**: zinc/neutral greys, white / near-black backgrounds, 1px borders (`border-zinc-200` / `zinc-800`), radius 8px, almost no shadows.
- **Brand = monochrome** (see §16.4): primary buttons, active nav and focus ring are near-black in light mode and white in dark mode. No invented brand hue.
- **Committee identity** via a small coloured dot only, never coloured cards.
- **Status colours**: muted semantic set (grey backlog, blue in progress, amber review, red overdue, green done). These and the committee dots are the only colour in the UI, kept desaturated so the black logo stays the strongest element.
- Typography: **Inter** (or Geist) 14px base, 13px dense tables, 600 weight for headings only. Tabular numbers in tables.
- Density like Linear: 36px rows, compact filters, keyboard shortcuts (C = create task, / = search).
- Light + dark mode from day one (shadcn tokens).
### 16.4 Logo & brand tokens (from `Incridea Stroke Font.png`)

**What the file is:** 2480 × 997 px PNG (aspect ≈ 2.49 : 1), **transparent background**. The "Incridea" script wordmark is **pure black (#000000)** with a thin **white outline**, sitting on a black swoosh bar that carries the tagline **INNOVATE.CREATE.IDEATE** in white. There are no other colours — the brand is strictly black and white.

**Brand tokens extracted** (shadcn CSS variables):

| Token | Light | Dark | Source |
|---|---|---|---|
| `--brand` | `#000000` | `#FFFFFF` | wordmark fill / its inverse |
| `--brand-foreground` | `#FFFFFF` | `#000000` | tagline & outline |
| `--primary` | `#0A0A0A` (zinc-950) | `#FAFAFA` (zinc-50) | brand, softened 1 step for UI text rendering |
| `--background` | `#FFFFFF` | `#09090B` | |
| `--muted` / `--border` | `#F4F4F5` / `#E4E4E7` | `#18181B` / `#27272A` | zinc neutrals |
| `--ring` | `#0A0A0A` | `#FAFAFA` | |

Committee dots (the only non-status hues, muted): SMC `#C2577A`, Media `#B7791F`, Digital `#3B6FB6`. Charts use these plus greys.

**Usage rules**
- File copied unchanged to `public/brand/incridea-logo.png` in Phase 0; rendered with `next/image`, fixed **height**, `width: auto`, `object-contain` → never stretched, cropped or recoloured.
- **Login page**: centred, 96–120 px tall on white (or on a white panel in dark mode), nothing else decorative.
- **Sidebar**: 40 px tall (≈ 100 px wide) at the top of a 240 px sidebar. Collapsed sidebar (56 px) shows the logo at 20 px height. At that size the tagline becomes unreadable — acceptable, since we may not crop it.
- **Dark mode**: the black wordmark disappears on a dark background (only the white outline would show). Instead of altering the logo, it sits on a small **white rounded chip** (8 px padding) in dark mode. If an official white/inverted version exists, we'd swap to that instead.
- Favicon: needs a square mark; we may not crop the wordmark, so the favicon uses a plain monochrome "I" placeholder until an official square icon is provided.

---

## 17. Main user workflows

**W1 — Onboarding**
Head sends invite link (committee + role pre-filled) → member signs in with college Google account → 3-step onboarding (profile, skills/software, availability) → lands on dashboard. Unknown emails without an invite see "Ask your head for an invite".

**W2 — Task lifecycle**
Coordinator creates task (or applies template) → assignee picker shows fit → assignee gets notification → moves to In progress → submits Drive/Figma link → auto "In review" → reviewer approves or requests changes (comment) → on approval: Done, or for public content → posted → paste live URL → Published.

**W3 — Cross-committee request**
SMC TL raises request to Media with brief + needed-by → Media Coordinator accepts (task auto-created, linked) → Media delivers & approves → request = Delivered → SMC notified, SMC's dependent post task unblocks.

**W4 — Event coverage**
Admin imports schedule CSV → Media Head opens Events, filters "Unplanned" → per event: apply coverage template by priority, assign crew (clash warnings), attach shot list and equipment → crew notified with call time → on the day crew taps On duty → after event: raw link submitted → edit tasks run → SMC posts → plan reaches Posted.

**W5 — Approval of public content**
Submission on a public-facing task → Head gets notification (or deputy) → opens review panel: preview links, checklist, previous versions → Approve / Request changes → if sponsor-related, goes to step 2 (Super Admin) → audit log entry.

**W6 — Availability**
Member adds exam dates once → pre-fest assignment picker greys them out → week before fest heads publish shifts → members choose → heads confirm → fest day: duty status toggles.

**W7 — Edition close & roll-over**
Super Admin exports reports & contribution data → marks edition closed (read-only) → creates next edition, cloning committees, teams, templates, task types → invites continuing members with new roles.

---

## 18. Development roadmap

Estimated for 1–2 student developers working part-time.

| Phase | Scope | Duration |
|---|---|---|
| **0. Foundations** | Repo, Next.js + Tailwind + shadcn setup, Supabase project, migrations for core tables, RLS helpers, auth (Google, college domain), app shell (sidebar, top bar, theme, logo), seed data | 1 week |
| **1. People** | Invites, onboarding flow, profiles, member directory with filters, skills & software taxonomy + ratings + verification, teams, admin for committees/roles/skills | 1.5 weeks |
| **2. Tasks** | Tasks CRUD, board/list/calendar, assignees, subtasks, dependencies, comments, templates, assignee fit picker, My Work | 2 weeks |
| **3. Approvals & Requests** | Submissions with versions, review levels, two-step approvals, review queue, cross-committee requests, in-app notifications, activity log | 1.5 weeks |
| **4. Events & Availability** | Event CSV import, coverage plans, crew, clash detection, unavailability, shifts, duty status | 1.5 weeks |
| **5. Dashboards** | Member/TL/Head/Admin dashboards, Recharts, workload table | 1 week |
| **— MVP launch to all three committees (≈ 8–9 weeks) —** | | |
| **6. v1.1** | Email reminders/digests, announcements, content calendar, equipment & bookings, brand kit, ⌘K search, .ics feed | 2 weeks |
| **7. v1.2 (before fest)** | Live / fest-day mode, PWA + push, sponsor deliverables, asset library, incident log | 2 weeks |
| **8. Post-fest** | Reports, contribution export, retrospectives, edition roll-over | 1 week |

Practical note: work backwards from the fest date. Phases 0–3 must be live when pre-fest promotion starts; Phase 4 when the event schedule is final; Phase 7 one week before Day 1 with a full rehearsal.

---

## 19. Open questions for you

1. **Logo variants** — received the black PNG (§16.4). Optional but helpful: an official **white version** (for dark mode), a **version without the tagline** (crisper in the sidebar), a **square icon** (favicon/PWA), and an SVG.
2. **Login** — do all members have a college Google Workspace email (e.g. `@nmamit.in`)? If so we restrict sign-in to that domain.
3. **Fest dates** for the next edition — to plan the roadmap backwards.
4. **Approximate headcount** per committee.
5. Do teams already exist inside committees (e.g. Media → Photo / Video / Edit)? If so, list them for seed data.
6. Should faculty coordinators get a **read-only Viewer** role?
7. Sponsor deliverables — owned by these committees, or by a separate Sponsorship committee that would need limited access?

# Project Progress

Last updated: 2026-12-04 (Phase 1)

## Status

| Phase | Status |
|---|---|
| Architecture & PRD ([docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)) | ✅ Done |
| Phase 0 — Foundations | ✅ Done and verified locally |
| Phase 1 — People (directory, onboarding, skills, teams) | ✅ Done and verified locally |
| Phase 2 — Task Management | ⏸ Not started (waiting for go-ahead) |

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
- **Availability** shows only work preferences and per-skill "available for work". Weekly availability belongs to the Availability module (Phase 4).
- **Task recommendations** are not built. The data is ready for them: per-skill proficiency, availability, preference and verification, skill↔committee links, and the scoring in `filterDirectory`.
- Taxonomy deletes are Super Admin-only at the DB level and have no UI; deactivate instead.
- A deactivated membership keeps its team rows (hidden from rosters and counts), so reactivating restores them.
- No remote/production Supabase project exists yet.
- Open product questions from ARCHITECTURE.md §19 (college domain, fest dates, headcounts, existing sub-teams) still unanswered.

## Local dev quick reference

```bash
npx supabase start        # Docker must be running
npm run dev               # http://localhost:3000
npm run test:rls          # RLS tests (on a freshly reset local DB)
npm test                  # unit tests
```

Seeded logins (local only, sign in by email link via Mailpit): `admin@example.com` (Super Admin), `rohan.kamath@example.com` (Media head), `ishaan.prabhu@example.com` (Media coordinator), `meera.pai@example.com` (SMC team leader), `nikhil.bhat@example.com` (member). Pending invite to try onboarding: `priya.new@example.com`.

Mailpit (sign-in emails): http://127.0.0.1:54324 · Studio: http://127.0.0.1:54323

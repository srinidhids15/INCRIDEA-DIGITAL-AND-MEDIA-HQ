# INCREDIA DIGITAL AND MEDIA HQ

@AGENTS.md

Internal web app for Incridea's three creative committees — **Social Media (SMC), Media, Digital** — to manage people, skills, tasks, event coverage and duties for each fest edition.

**Start every session by reading [docs/DEV_HANDOFF.md](docs/DEV_HANDOFF.md) and [PROJECT_PROGRESS.md](PROJECT_PROGRESS.md).** Detailed spec: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (read only the sections you need). Past phase reports: [docs/progress-history.md](docs/progress-history.md).

## Stack
Next.js 16.5 (App Router, Cache Components, React Compiler, Turbopack) · React 19 · TypeScript · Tailwind CSS v4 · shadcn/ui on Base UI · lucide-react · sonner · next-themes · Supabase (Postgres 17, Auth, Storage, pg_cron) via `@supabase/ssr`.

## Layout
- `src/app/(app)/…` signed-in pages; `src/app/login`, `auth/*`, `onboarding`, `no-access`.
- `src/lib/<module>/` per module: `queries.ts` (server reads), `actions.ts` (server actions), pure helpers + `*.test.ts`. Modules: `people`, `tasks`, `events`, `availability`, `projects`, `assets`, `requests`, `brand`, `analytics`, `reports`.
- `src/components/{ui,shell,people,tasks,events}`; nav in `src/components/shell/nav.ts`.
- `supabase/migrations/` (forward-only), `supabase/seed.sql` (fictional dev data), `supabase/tests/rls_*.sql`.

## Brand & design
- Official logo: `public/brand/incridea-logo.png`, rendered **only** through `<Logo />` (`src/components/logo.tsx`). Never redraw, recolour, crop or stretch it.
- Minimal monochrome design system (tokens in `src/app/globals.css`); reuse existing shadcn components and page patterns. Do not redesign the app shell.
- Mobile-friendly (check 375 px). All times stored UTC, shown/entered in **Asia/Kolkata** (`src/lib/tasks/dates.ts`, `src/lib/events/schedule.ts`).

## Database
- Everything is scoped to an **edition** (one active). Committees join editions; memberships = (profile, committee, edition, role, status).
- Composite FKs carry `edition_id` (and `committee_id`) so child rows can't cross editions/committees.
- RLS on every table; permission helpers in SQL (`has_role_at_least`, `is_edition_member`, `can_manage_task`, `can_manage_coverage`, `can_assign_duty`, …). Workflow state changes go through security-definer functions, not direct column writes.
- Regenerate types after schema changes: `npm run gen:types`.

## Auth
Supabase email magic link (`/auth/confirm`, token_hash); Google OAuth wired but off. Invite-only: `accept_my_invites()` turns invites into memberships. Layers: `src/proxy.ts` (session refresh/redirect, convenience only) → `getSession()` in `src/lib/auth.ts` (server check every render) → **Postgres RLS (the real boundary)**.

## Roles
Per committee: `member` < `team_leader` < `coordinator` < `head`; plus global **Super Admin** (`profiles.is_super_admin`). Team leaders act only within their team. Seeing another committee's data never grants rights to change it. UI hints via `access()` / `taskAccess()` / `eventAccess()`; never rely on hiding UI for security.

## Rules
- Use **local Supabase only**. Never link, push to, reset or modify a remote/production database.
- New **forward-only** migrations; never edit an applied migration.
- Don't rewrite working modules or remove features; extend them. One task system (`create_task`, `set_task_status`, …) — no duplicates.
- Nothing is auto-assigned (tasks, duties); recommendations only. Don't pretend data exists (e.g. availability before it's built).
- Every page: `export const instant = false`. Run `npx next typegen` for `PageProps`. React Compiler: no manual memo, no components declared inside render. Base UI: `render` prop; `Button` rendering a `Link` needs `nativeButton={false}`.
- Server actions return `ActionResult` via `fail()` / `noRows()` (`src/lib/people/result.ts`); clients call them with `useAction()`.
- Keep a `shortcut:` comment on any known-limited shortcut.

## Security
Only `NEXT_PUBLIC_SUPABASE_URL` and the publishable key reach the browser; no service-role key in the app. Don't weaken phone-number visibility (`profile_private`). Validate input in actions and SQL. Seed data uses `@example.com` only. Storage: private buckets use signed URLs; uploads type/size-limited.

## Commands
```bash
npx supabase start            # Docker required
npm run dev                   # http://localhost:3000 (Mailpit: http://127.0.0.1:54324)
npx supabase db reset         # local only: migrations + seed
npm run test:rls              # RLS tests (fresh local DB)
npm test                      # unit tests
npx supabase db lint && npx supabase db advisors
npx tsc --noEmit && npx eslint . && npm run build
```

## Preserving functionality
Before finishing any phase: re-run all commands above, browser-test as head, coordinator, team leader, member and Super Admin (desktop + 375 px), and re-check earlier phases' pages. Then update `docs/DEV_HANDOFF.md`, `PROJECT_PROGRESS.md` and append the phase report to `docs/progress-history.md`. Keep chat summaries short.

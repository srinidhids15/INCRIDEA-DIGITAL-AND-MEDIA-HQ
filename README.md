# Incridea Digital & Media HQ

Internal workspace for Incridea's Social Media, Media and Digital committees.
Product & architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Deploying: [docs/PRODUCTION_RUNBOOK.md](docs/PRODUCTION_RUNBOOK.md).

Stack: Next.js 16 (App Router) · TypeScript · Tailwind v4 · shadcn/ui (Base UI) · Supabase (Postgres, Auth, RLS).

## Local setup

Needs Node 20+ and Docker Desktop (running).

```bash
npm install
npx supabase start          # local Postgres + Auth + Mailpit; applies migrations + seed
cp .env.example .env.local  # paste the Publishable key from `npx supabase status`
npm run dev                 # http://localhost:3000
```

**Sign in locally** with "Email me a sign-in link"; the email lands in Mailpit at http://127.0.0.1:54324.

**Make yourself super admin** after your first sign-in:

```bash
npx supabase db query "update profiles set is_super_admin = true where email = 'you@example.com';"
```

Or use Studio at http://127.0.0.1:54323 → SQL editor.

Without super admin or a committee invite you'll see the "not on a committee yet" page. That's intended.

## Google sign-in

1. Google Cloud Console → OAuth client (Web). Authorised redirect URI: `http://127.0.0.1:54321/auth/v1/callback` (local) or `https://<project>.supabase.co/auth/v1/callback` (cloud).
2. Put the client ID/secret in `.env.local` (`SUPABASE_AUTH_EXTERNAL_GOOGLE_*`), set `"enabled": true` under `auth.external.google` in `supabase/config.jsonc`, then `npx supabase stop && npx supabase start`.
3. Optional: `ALLOWED_EMAIL_DOMAIN=yourcollege.edu` to restrict sign-in to college accounts (enforced server-side).

## Database

- Migrations: `supabase/migrations/`. New one: `npx supabase migration new <name>`. Reset local DB: `npx supabase db reset`.
- Every table has Row-Level Security. Permission helpers (`is_super_admin`, `my_role`, `has_role_at_least`, `can_grant_role`, …) live in the core migration; use them in new policies.
- Invites become memberships automatically on sign-in (`accept_my_invites()`).
- Tests: `npm run test:rls` (RLS, 548 checks; transactional, run on a freshly reset local DB) and `npm test` (unit tests).
- After a schema change: `npm run gen:types` to refresh `src/lib/database.types.ts`.
- Sign-in emails use `supabase/templates/magic_link.html`, which links to `/auth/confirm?token_hash=…`, so links work across devices. Production needs the same template, the right Site URL, and custom SMTP.
- Performance/security advisor: `npx supabase db advisors` (should report 0 findings).

## Brand

`public/brand/incridea-logo.png` is the official logo, byte-for-byte. Render it only via `<Logo />` (fixed height, never stretched, white chip in dark mode).

# Production runbook

How to take Incridea Digital & Media HQ from local Supabase to a hosted Supabase project + Vercel.
Nothing here has been run against a live system yet. Every step marked **(manual)** is done by a person
with the right accounts; never paste secrets into this repo, chat, issues or docs.

Contents: 1 Accounts · 2 Supabase project · 3 Auth · 4 Migrations · 5 Vercel · 6 Domain · 7 First admin ·
8 Post-deploy checks · 9 Backups & recovery · 10 Upgrades · 11 Security notes

---

## 1. What you need (manual)

| Item | Why |
|---|---|
| Supabase account, a **Pro** plan project in a region near India (e.g. `ap-south-1` Mumbai) | Daily backups, PITR add-on, no project pausing, custom SMTP limits |
| Vercel account (team or hobby) connected to the GitHub repo | Hosting |
| An SMTP provider (Resend, Postmark, SES, Brevo, Zoho…) with a verified sending domain (SPF + DKIM + DMARC) | Magic-link and invite emails; Supabase's built-in sender is for testing only (2 emails/hour) |
| A domain or subdomain, e.g. `hq.incridea.in` | Site URL, cookies, emails |
| Optional: Google Cloud OAuth client | Only if Google sign-in is turned on |
| Supabase CLI ≥ the version in `package-lock.json` (`npx supabase --version`) | Migrations |

## 2. Supabase project (manual)

1. Dashboard → **New project**. Strong DB password, kept in your password manager only.
2. **Project Settings → API**: note the Project URL and the **publishable** key. The secret/service-role key is **never** used by this app; don't copy it anywhere.
3. **Database → Extensions**: nothing to enable by hand. The migrations create `pg_cron` (tasks + events reminders) and everything else they need.
4. **Storage**: buckets are created by the migrations (`avatars`, `portfolio`, `event-covers` public; `task-files`, `assets`, `requests`, `brand` private), with size and MIME limits.
5. **Project Settings → General**: confirm the project is not on a plan that pauses when idle.

## 3. Auth configuration (manual, Dashboard → Authentication)

Hosted projects don't read `supabase/config.jsonc`; copy these settings by hand.

| Setting | Value |
|---|---|
| URL Configuration → **Site URL** | `https://<your-domain>` (no trailing slash) |
| URL Configuration → **Redirect URLs** | `https://<your-domain>/auth/callback` and `https://<your-domain>/auth/confirm`. Add a Vercel preview pattern only if you test previews against production auth (not recommended). No wildcards on other hosts. |
| Sign In / Providers → **Email** | Enabled. "Confirm email" **on** is fine (magic link confirms). |
| Sign In / Providers → **Allow new users to sign up** | **On.** Invitees are created through magic-link sign-up; the hook below makes it invite-only. Turning it off would block every invitee. |
| **Auth Hooks → Before User Created** | Type *Postgres*, schema `public`, function `hook_before_user_created`. Created by migration `20261212000000_signup_gate.sql`. Refuses any email without a live invite (once a Super Admin exists). |
| Allow anonymous sign-ins | Off |
| Emails → **SMTP Settings** | Your provider's host/port/user/password, sender `no-reply@<your-domain>`, sender name "Incridea Digital & Media HQ" |
| Emails → **Templates → Magic Link** *and* **Confirm signup** | Subject `Your sign-in link for Incridea Digital & Media HQ`; body = contents of `supabase/templates/magic_link.html` (both templates; new invitees get "Confirm signup") |
| Rate Limits | Emails sent: ~30/hour to start (raise before invite waves); token verifications / sign-ins: defaults |
| Sessions (Pro) | Optional: inactivity timeout 7 days. JWT expiry stays 3600 s; refresh-token rotation stays on |
| Google (optional) | Client ID/secret from Google Cloud; Google's authorised redirect URI = `https://<project-ref>.supabase.co/auth/v1/callback`. Set `ALLOWED_EMAIL_DOMAIN` if only college accounts may sign in |
| Attack protection (optional) | CAPTCHA (Turnstile/hCaptcha) needs a small login-form change; not built |

## 4. Database migrations

### 4.1 Pre-migration checks (local)
```bash
git status                        # clean, on the commit you are deploying
npx supabase db reset             # local only: all migrations + seed apply cleanly
npm run test:rls && npm test
npx supabase db lint && npx supabase db advisors
npx tsc --noEmit && npx eslint . && npm run build
```

### 4.2 First deployment (empty project)
Run from your machine, one time, by the person who owns the project:
```bash
npx supabase login
npx supabase link --project-ref <project-ref>     # asks for the DB password
npx supabase db push --dry-run                    # lists the 13 migrations below; nothing applied yet
npx supabase db push                              # applies them in order. Never pass --include-seed.
```
`supabase/seed.sql` is fictional dev data (`@example.com` users, sample events). It must never reach production.

Migration order (filename order, all forward-only):

| # | File | Contents |
|---|---|---|
| 1 | `20261204000000_core.sql` | editions, committees, profiles, memberships, invites, RLS helpers |
| 2 | `20261205000000_people.sql` | people directory, skills, equipment, avatars/portfolio buckets |
| 3 | `20261205000100_skills_taxonomy.sql` | skill catalogue (reference data) |
| 4 | `20261206000000_tasks.sql` | tasks, task files bucket, **pg_cron `task-deadline-reminders`** |
| 5 | `20261206000100_task_categories.sql` | task categories |
| 6 | `20261207000000_events.sql` | events, coverage, duties, covers bucket, **pg_cron `event-reminders`** |
| 7 | `20261207000100_event_config.sql` | event configuration |
| 8 | `20261208000000_event_cancel_reason.sql` | cancel reasons |
| 9 | `20261209000000_availability.sql` | availability |
| 10 | `20261209000100_availability_conflicts.sql` | conflict checks |
| 11 | `20261210000000_projects_assets.sql` | projects, asset library, assets bucket |
| 12 | `20261211000000_operations.sql` | support requests, Brand Kit, analytics, activity feed, requests/brand buckets |
| 13 | `20261212000000_signup_gate.sql` | invite-only `before_user_created` hook function |

### 4.3 Post-migration verification (SQL editor, read-only queries)
```sql
select count(*) from supabase_migrations.schema_migrations;                 -- 13
select jobname, schedule, active from cron.job;                             -- task-deadline-reminders, event-reminders, both */15, active
select id, public, file_size_limit from storage.buckets order by id;        -- 7 buckets; only avatars, event-covers, portfolio public
select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;    -- 0 rows (RLS on every table)
select count(*) from public.profiles;                                        -- 0 before anyone signs in (no seed!)
```
Then Dashboard → **Advisors** (Security and Performance): expect no errors.

### 4.4 Later migrations
1. Write a new forward-only file locally, test with `db reset` + full test suite.
2. **Take a backup first** (section 9), then `npx supabase db push --dry-run` → `npx supabase db push`.
3. Deploy the app (Vercel) **after** the migration if the code needs the new schema; ship schema changes that are additive so the old app keeps working during the gap.
4. Run the 4.3 checks again, plus whatever the new migration adds.

## 5. Vercel (manual)

1. **New Project** → import the GitHub repo. Framework: Next.js (auto). Build `npm run build`, output default. Node 20+.
2. **Environment variables** (Production; set the same for Preview only if previews use a separate *staging* Supabase project):

| Name | Value | Exposed to browser |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` | yes (by design) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the publishable key | yes (by design; RLS is the boundary) |
| `ALLOWED_EMAIL_DOMAIN` | optional, e.g. the college domain | no |

   No other variables. Never add a service-role/secret key. `SUPABASE_AUTH_EXTERNAL_GOOGLE_*` are for local Supabase only; on hosted Supabase they live in the Auth dashboard.
3. The CSP in `next.config.ts` reads `NEXT_PUBLIC_SUPABASE_URL` **at build time** to allow that origin. After changing the Supabase URL, redeploy (a rebuild), not just "restart".
4. Deployment Protection: keep Preview deployments protected (Vercel Authentication) so previews aren't public.
5. Optional: Vercel Firewall → rate-limit rule on `POST /login` (e.g. 10/min per IP) as a second layer over Supabase's email limits.

## 6. Custom domain (manual)

1. Vercel → Project → Domains → add `<your-domain>`; create the DNS record it shows (CNAME to `cname.vercel-dns.com` or A record). HTTPS is automatic.
2. Make it the production domain; redirect the `*.vercel.app` URL to it.
3. Update Supabase **Site URL** and **Redirect URLs** (section 3) to exactly this domain.
4. SMTP sending domain: SPF, DKIM and DMARC records from your provider, so magic links don't land in spam.

## 7. First Super Admin and real data (manual)

1. Open `https://<your-domain>/login`, request a link with your own email. Until a Super Admin exists the hook lets anyone sign up, so do this **immediately** after deploy.
2. SQL editor:
   ```sql
   update public.profiles set is_super_admin = true where email = '<your email>';
   ```
   From now on only invited emails can create accounts.
3. Create the edition and attach the three committees (the committees themselves come from migration 3; there is no editions screen yet):
   ```sql
   insert into public.editions (name, year, is_active) values ('Incridea 2027', 2027, true);
   insert into public.edition_committees (edition_id, committee_id)
   select e.id, c.id from public.editions e cross join public.committees c where e.is_active;
   ```
   Then in the app invite the three heads (People → Invite). Heads invite their coordinators, team leaders and members.
4. Leave the Brand Kit empty until the Digital head uploads the official files. Don't invent colours or guidelines.
5. Check for stray sign-ups: `select email, created_at from auth.users order by created_at;` and delete any unknown accounts in Dashboard → Authentication → Users.

## 8. Post-deployment checks

- [ ] `https://<your-domain>` redirects to `/login`; magic link email arrives (from your SMTP sender), opens `/auth/confirm`, lands on the dashboard.
- [ ] An uninvited email gets "This workspace is invite-only…" on the login page and no account in Auth → Users.
- [ ] An invited email signs in and lands in the right committee and role.
- [ ] Response headers (`curl -sI https://<your-domain>/login`): `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`; no `X-Powered-By`.
- [ ] Browser console has no CSP violations on: dashboard, a task with a file, an asset (image, video, PDF preview), Brand Kit download, Reports CSV download, avatar upload.
- [ ] Upload limits: a file above the bucket limit or of a disallowed type is refused.
- [ ] Private file links expire (signed URLs, 1 hour).
- [ ] After 15 minutes, `select * from cron.job_run_details order by start_time desc limit 5;` shows successful runs.
- [ ] As a member: Analytics, Reports, Activity are refused; `/reports/export?type=memberships` returns 403.
- [ ] Mobile (375 px): login, dashboard, Now & Next.

## 9. Backups and recovery

**Database**
- Pro plan includes **daily backups** (7 days). Turn on the **Point-in-Time Recovery** add-on before the fest weeks if the budget allows (restore to any second).
- Before every migration and before fest day, take your own logical backup of the linked project (`--remote`; without it the CLI dumps the *local* DB):
  ```bash
  npx supabase db dump --remote -f backup-$(date +%F)-schema.sql
  npx supabase db dump --remote --data-only -f backup-$(date +%F)-data.sql
  npx supabase db dump --remote --role-only -f backup-$(date +%F)-roles.sql
  ```
  Store the files encrypted (they contain names, emails and phone numbers), outside git, with restricted access. Delete old copies after the edition.
- Auth users live in the `auth` schema; the data dump includes them.

**Storage**
- Database backups do **not** contain storage files. Buckets hold uploads (assets, task files, request files, brand files, avatars).
- Before the fest and after it, copy the buckets with the S3-compatible API (Dashboard → Storage → S3 access keys, generated for the backup only and revoked afterwards) using `rclone` or `aws s3 sync`, into a private location.
- Deleting a row doesn't remove its files in every module; an occasional orphan check is fine, but never bulk-delete storage without a backup.

**Rollback strategy (migrations are forward-only)**
1. App bug, schema fine → Vercel → Deployments → **Promote** the previous deployment (instant).
2. Migration failed half-way → `db push` stops at the failing file and doesn't record it as applied. Check what it left (`supabase migration list`, the SQL editor), undo any partial objects with a reviewed SQL script, fix the file locally (it was never recorded), test, push again.
3. Migration applied but wrong → write a **new** corrective migration (never edit or delete an applied one), test locally, push.
4. Data damaged → restore: PITR to just before the incident (Dashboard → Database → Backups), or restore the daily backup, or restore the logical dump into a **new** project and copy the affected rows back. Restoring replaces the whole database, so note what was written after the restore point first.
5. Storage files lost → copy back from the bucket backup.

## 10. Upgrades
- `npm audit` and dependency bumps on a branch; full local test suite + build; deploy to a staging project first if one exists.
- Supabase CLI and Postgres version upgrades: follow Supabase's dashboard prompts outside fest weeks, after a backup.

## 11. Security notes (state at handover)

- **Boundary**: Postgres RLS on every table, permission helpers in SQL, workflow changes through security-definer functions; the app's own checks are hints. 548 RLS checks.
- **Sign-up**: invite-only via the `before_user_created` hook (+ optional `ALLOWED_EMAIL_DOMAIN`).
- **Keys**: only the Supabase URL and publishable key reach the browser.
- **Headers**: CSP (`script-src 'self' 'unsafe-inline'`, Supabase origin only for images/media/frames/connections, `frame-ancestors 'none'`, `object-src 'none'`), HSTS, nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy, COOP. `'unsafe-inline'` for scripts is required by Cache Components / partial prerendering (nonces need fully dynamic rendering); no user HTML is ever rendered (`dangerouslySetInnerHTML` isn't used), so React escaping is the XSS defence.
- **Files**: bucket size/MIME limits are enforced by Supabase Storage; private buckets use 1-hour signed URLs. MIME type is the one the browser declares. `avatars`, `portfolio` and `event-covers` are public buckets: anyone holding a URL can view those images.
- **Rate limits**: Supabase Auth limits email sends, sign-ins and token verifications per IP/hour. Server actions require a session and are bound by RLS. No app-level limiter (optional Vercel Firewall rule, section 5).
- **Sessions**: `@supabase/ssr` cookies (SameSite=Lax), 1-hour JWT, rotating refresh tokens; proxy refreshes on every request; HSTS keeps cookies on HTTPS.
- **Exports**: same RLS scope as the pages, `no-store`, phone numbers never exported, spreadsheet formula injection neutralised.

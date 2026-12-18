# Supabase setup and deployment

The app uses the root `.env.local` with `VITE_SUPABASE_URL` and the publishable key only. Never put a `service_role`/secret key in a `VITE_*` variable, source file, or chat.

## Important current status

- Auth health was checked successfully with the publishable key (HTTP 200).
- PostgREST returned HTTP 401 during probe; migrations/schema are not deployed yet, and this response is not a complete database/RLS verification.
- Supabase CLI was not available in the execution environment and CLI install was denied. No remote migration, Auth configuration, Edge Function, or RLS test was performed.
- `src/components/AuthPanel.tsx` has a demo hard-off (`authEnabled = false`); public sign-up/reset do not accept credentials. `/admin` login is separate and permits sign-in only (no sign-up).
- The contact form has a hard-off in `src/App.tsx`; inputs and submit are disabled. No PII is sent or stored.
- `submit-application` has a separate source hard-off (`APPLICATIONS_ENABLED = false`) before it reads the request body. Also require privacy secrets before any future enablement.
- Do not deploy or enable public Auth signup until demo data-collection policy and project settings have been intentionally reviewed. The SQL schema can be reviewed/applied separately; it does not collect visitor PII by itself.

## Deployment after installing Supabase CLI

1. Set `project_id` in `config.toml` to the exact project ref from Supabase dashboard.
2. For a public release, set Auth Site URL and Redirect URLs to the actual deployment URL. Auth signup is disabled in `config.toml` while demo mode is active; keep it disabled unless intentionally required.
3. Install Supabase CLI from official Supabase docs. From project root run:

```powershell
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase migration list
supabase db push
```

Review migration contents and CLI's target project before confirming `db push`, especially if target has existing tables/policies with same names. The `submit-application` function remains source-disabled by default; do not enable real collection until the approved privacy notice is published. Request contract: `name`, `phone`, `direction_id` (UUID or null), `direction_name`, `preferred_contact_time`, and `consent_given`; unknown fields are rejected. It computes HMAC-SHA256 over the gateway client IP using server-only `APPLICATION_RATE_LIMIT_HMAC_SECRET`, calls `public.consume_application_rate_limit` with the service-role client, then inserts an explicit allow-list of DB columns. Raw IP is not persisted. IP extraction assumes Supabase Edge Gateway appends/overwrites X-Forwarded-For; verify that behavior for the target deployment before relying on IP-based limits. Local hard-off verification: install Supabase CLI and Docker, run `supabase start`, copy `supabase/functions/submit-application/.env.example` to `supabase/functions/submit-application/.env.local`, set a random HMAC secret (at least 32 bytes), keep `PRIVACY_NOTICE_ACTIVE=false`, then run `supabase functions serve submit-application --env-file supabase/functions/submit-application/.env.local`. It should return 503 before reading/parsing request body. Run `npm run test:edge` for pure unit tests. For future approved deployment only:

```powershell
# Keep this unset until the approved privacy notice is published and the code hard-off is reviewed.
$hmac = node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"
supabase secrets set APPLICATION_RATE_LIMIT_HMAC_SECRET=$hmac SITE_ORIGINS=https://YOUR_APPROVED_SITE_ORIGIN PRIVACY_NOTICE_ACTIVE=true PRIVACY_NOTICE_VERSION=YOUR_APPROVED_NOTICE_VERSION
Remove-Variable hmac
# After a reviewed code change enabling APPLICATIONS_ENABLED:
supabase functions deploy submit-application
```

Do not place service role in `VITE_*`; Supabase CLI injects it into the Edge runtime. Do not run the enable/deploy steps for this demo before the privacy notice and collection approval exist.

```powershell
supabase functions deploy set-admin-role
supabase secrets set BOOTSTRAP_ADMIN_EMAIL=the-dedicated-test-email
# Do NOT set ADMIN_BOOTSTRAP_ENABLED for the initial-admin local script path.
```

It additionally requires a current ADMIN session and exact fixed email match; it cannot create the first ADMIN.

Do not set `PRIVACY_NOTICE_ACTIVE` or `PRIVACY_NOTICE_VERSION` for demo. The function also requires an explicit reviewed code change setting `APPLICATIONS_ENABLED = true`; leave it false until the real owner's approved privacy notice and operational approval exist. Supabase provides `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` only to Edge Function runtime; never copy service role into Vite/client env.

### Apply the bootstrap RPC to an already-migrated remote project

Do not rerun the initial schema migration. Apply only the new additive migration after checking the linked Supabase project:

```powershell
supabase migration list
supabase db push
```

The pending migration is `supabase/migrations/20261218000200_admin_bootstrap_rpc.sql`. Review its target before confirmation. It grants `service_role` EXECUTE on one narrow function, revokes its direct UPDATE on `public.profiles`, and grants no new rights to `anon` or `authenticated`. It does not alter/delete rows during application.

## Auth behavior and first ADMIN

Public signup in source creates Auth users only; migration trigger creates profile with `USER` and ignores user-controlled metadata. UI signup/login/reset is deliberately disabled in demo. After launch approval and enabling signup, normal users cannot submit profile rows or update the `role` field. Admin access requires both trusted `app_metadata.role = ADMIN` and matching ADMIN profile.

For a test administrator only after all migrations are deployed, use the local bootstrap script. It generates a cryptographically random password, creates the Auth user using Admin API with a service key supplied only in the shell environment, then invokes `public.bootstrap_confirmed_admin` to atomically set and verify both profile role and protected `raw_app_meta_data`. It writes credentials into gitignored `.env.local` only after successful role checks:

```powershell
$env:SUPABASE_SERVICE_ROLE_KEY = '<read from Supabase Dashboard → Project Settings → API → secret/service_role; do not paste into chat>'
$env:ADMIN_EMAIL = 'a dedicated test mailbox you control'
npm run admin:create
Remove-Item Env:SUPABASE_SERVICE_ROLE_KEY
Remove-Item Env:ADMIN_EMAIL
```

Only run after applying the follow-up migration below and double-checking the linked project ref. The function removes broad `service_role` UPDATE on `public.profiles`; no extra table privileges are given to `anon` or `authenticated`. Never run on production customer data. The script does not print the generated password. Read it locally from `.env.local`, sign in at `/admin`, change it through a secure approved recovery/password-update flow, then delete `ADMIN_TEST_PASSWORD` from `.env.local`. If role assignment or verification fails, cleanup of the newly created Auth user is attempted; if cleanup itself fails, the script reports this and the remaining unprivileged Auth account must be removed manually.

No public admin signup or role-setting endpoint exists. The `set-admin-role` Edge Function is an optional audited promotion path for a pre-authorized current ADMIN, tied to a fixed `BOOTSTRAP_ADMIN_EMAIL`; keep `ADMIN_BOOTSTRAP_ENABLED` unset unless specifically needed.

## Security model in migration/function

- RLS enabled for all app-owned tables; browser table grants are allow-listed.
- Public reads only for published directions, schedule, pricing, public settings, and direction image objects.
- Browser roles have no INSERT policy/privilege for applications and no USER read/update policy. Admin can read/update; function service-role path inserts.
- `profiles` can be read/updated only by self/admin; no browser INSERT grant/policy. A trigger ignores non-operator role on insert and rejects role changes from non-trusted DB sessions.
- `is_admin()` requires both protected JWT `app_metadata.role` and matching database profile role; user-editable metadata/localStorage is not authorization.
- Edge Function validates bounded fields, consent, origin allowlist, and HMAC-keyed IP rate limit; it is hard-disabled before reading the body in demo.
- Storage direction image bucket permits public reads, admin-only writes.

## Edge Function validation tests

Run the pure validation/HMAC tests locally without contacting Supabase:

```powershell
npm run test:edge
```

For an Edge Runtime smoke test, with Supabase CLI installed and logged in, start the local Supabase stack (`supabase start`) and serve the still-disabled function:

```powershell
Copy-Item supabase/functions/submit-application/.env.example supabase/functions/submit-application/.env.local
# Keep APPLICATIONS_ENABLED=false in source and PRIVACY_NOTICE_ACTIVE=false in local env.
supabase functions serve submit-application --env-file supabase/functions/submit-application/.env.local
```

In a second terminal, send an OPTIONS request (expect 204) and a POST with a non-empty body (expect 503 before body parsing while the kill switch remains off). Do not use real personal data in test requests. The unit tests cover schema validation, unknown privileged fields, IP parsing, consent, and HMAC output. Deno and Supabase CLI were not available in the implementation environment, so an actual local Edge Runtime/database integration test was not run.

## Manual checks after applying migration

Before taking the site live, use two test Auth users (one USER, one manually-promoted ADMIN) and verify:

- Signup metadata containing `{ "role": "ADMIN" }` still yields only USER profile; registration UI remains off until launch approval.
- USER direct REST attempts to insert a profile, change own role, list applications, insert/update application, or modify published content are rejected/return no rows.
- ADMIN sees applications and can manage content; unauthenticated users see only published content.
- Function returns 503 without reading/saving payload while `APPLICATIONS_ENABLED` is false.
- After a future approved enablement only: valid application insert succeeds, malformed/oversized payload gets 400/413, missing consent rejected, rate limit returns 429, and no application PII is exposed in response/logs.
- Enable signup only after reviewed redirects, confirmation email, and operational/legal decisions. Test sign-in, sign-out, password reset, and recovery redirect.

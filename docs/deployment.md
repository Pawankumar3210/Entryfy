# Deployment guide (Vercel + Supabase)

> **Status: not deployed.** The build environment had no Vercel or Supabase credentials, so no deployment was attempted and nothing here claims one succeeded. Follow these steps with your own accounts.

## A. Supabase (production project)
1. Create a project; apply the four migrations in order (see setup guide). Do **not** run demo seeds on production.
2. Authentication → URL configuration: Site URL = your Vercel URL; Redirect URLs include `https://<your-domain>/auth/callback`.
3. Storage: migration `…04_storage.sql` creates the poster bucket and policies; verify in Storage that the bucket exists.
4. Promote your own admin account (setup guide §5).

## B. Vercel
1. Push the repo to GitHub → Vercel → *Add New Project* → import. Framework preset: Next.js (no config needed).
2. Environment variables (Production + Preview): `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `ENTRYFY_ENV=production`. Leave `ENTRYFY_ALLOW_DEMO_SEED` unset.
3. Deploy. Scheduled reminders: add `vercel.json` with a cron such as `{"crons":[{"path":"/api/cron/reminders","schedule":"0 * * * *"}]}`; Vercel sends `Authorization: Bearer $CRON_SECRET` automatically when `CRON_SECRET` is set.
4. Smoke test: sign up, promote admin, create/publish an event, book it with the demo card, view the QR ticket, check in.

## C. Pre-demo checklist
- [ ] Site URL and redirect URLs match the deployed domain
- [ ] Banner "DEMO MODE — NO REAL MONEY WILL BE CHARGED." visible on checkout
- [ ] No service key in any `NEXT_PUBLIC_*` variable
- [ ] Email confirmation setting understood (affects sign-up flow)
- [ ] Run `E2E_EXTERNAL=1 E2E_BASE_URL=<preview-url>` only against a dedicated **test** project, never production

## D. Rollback
Vercel → Deployments → promote a previous deployment. Database changes are forward-only migrations; write a new migration to revert.

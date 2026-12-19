# Supplyline

Supplyline is a wholesale ordering app for one distributor and its invited retail shops. Staff use `/dashboard` to manage daily work. Retailers use `/shop` to order, review delivery and check their balances.

## Run locally

Use Node.js 22.13 or later. From this directory, run:

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). With no Supabase URL configured, the loopback-only demo shows three sign-in buttons:

| Account | Access |
| --- | --- |
| Distributor dashboard | Northstar Wholesale staff |
| The Corner Store | Standard wholesale price list |
| Garden Market | Preferred retailer price list |

Demo sign-in uses signed HTTP-only session cookies and sends no email or SMS. A local embedded PostgreSQL database applies the same schema, policies and business functions as the Supabase application, excluding the Cron integration. Demo data persists under `.demo/pg`. Set `DEMO_DATA_DIR` to a fresh directory for an independent dataset. Restarting the local server ends existing demo sessions.

On the seeded catalog, Sparkling Water is ₹360.00 for The Corner Store and ₹330.00 for Garden Market. The Corner Store’s delivered order #1041 includes an unavailable SKU and an older price. Staff can open order #1047 and propose a reduction. A staff and retailer session can run side by side in separate browser profiles.

## Supabase setup

1. Create a Supabase project. Enable `pg_cron`, `pg_net` and Vault where required by the project. Link the Supabase CLI and run `supabase db push` to apply [the versioned migrations](./supabase/migrations).
2. Copy [.env.example](./.env.example) to `.env.local`. Set the project URL and publishable key. Set `SUPABASE_SECRET_KEY` as a server-only secret for staff phone provisioning and the reminder endpoint.
3. Disable public sign-ups in Supabase Auth. Enable email sign-in. In the email OTP template include `{{ .Token }}` so invited staff receive a code. Configure SMTP for pilot users. Create the initial staff user with a confirmed email in the Auth dashboard.
4. Use the SQL editor to create the distributor, default price list and initial staff membership. Replace the example UUID with the Auth user ID before running this transaction:

```sql
begin;
insert into distributors (id, name, time_zone, minimum)
values ('20000000-0000-4000-8000-000000000001', 'Northstar Wholesale', 'Asia/Kolkata', 50000);
insert into price_lists (distributor_id, name, is_default)
values ('20000000-0000-4000-8000-000000000001', 'Standard wholesale', true);
insert into members (user_id, distributor_id, role, label)
values ('00000000-0000-0000-0000-000000000000', '20000000-0000-4000-8000-000000000001', 'staff', 'Pilot staff');
commit;
```

5. Enable phone sign-in in Supabase Auth and configure a supported SMS provider. In the dashboard, create an approved retailer with an E.164 phone number, save it, reopen it and select **Provision phone sign-in**. Share `/shop` with the shopkeeper. They can request an OTP from the sign-in screen. If a retailer replaces their phone, also update the linked Supabase Auth account through the Auth dashboard.

[The seed](./supabase/seed.sql) is for a disposable database. `supabase db reset` applies it to a local Supabase stack. The normal production migration command should run without `--include-seed`. Use the embedded demo for credential-free sign-in.

## Catalog and delivery

The catalog stores prices in INR minor units. CSV import takes prices in rupees and requires these headers:

```csv
sku,name,category,unit,pack_size,pack_item,price,available,featured,is_new
BEV-101,Sparkling Water 500 ml,Beverages,case,24,bottles,360.00,true,true,false
```

Use `true` or `false` for flags. The import screen checks rows before an all-or-nothing update. Existing SKUs update the product and its default price. New products start with the same price on all existing lists. A new price list copies current default prices so it is usable immediately.

Routes accept same-day orders strictly before the local cutoff on a configured delivery day. Checkout rolls to the next configured day at the cutoff. If the route has no configured days, staff confirms the date separately. The stored order retains its route, order line snapshots, and any retailer-approved revision.

## Payment reminders

The migration schedules Supabase Cron daily at 03:30 UTC (09:00 India time). Configure the endpoint after deployment by adding the following Vault secrets with project-specific values:

```sql
select vault.create_secret('https://your-app.example/api/reminders', 'supplyline_reminder_url');
select vault.create_secret('YOUR_RANDOM_JOB_SECRET', 'supplyline_reminder_secret');
```

Set the same random secret as `REMINDER_JOB_SECRET` in the server environment. The endpoint defaults to dry-run and records at most one dry-run attempt per overdue invoice per distributor-local date. The reminder job checks the current invoice balance again immediately before calling a provider. To inspect attempts, use the `reminder_attempts` table in the Supabase dashboard.

For live mode, set `REMINDER_DRY_RUN=false`, `REMINDER_CHANNEL=sms` or `whatsapp`, and configure `REMINDER_GATEWAY_URL` and `REMINDER_GATEWAY_TOKEN`. The gateway is a provider adapter you operate, separate from Supabase Auth SMS. It must accept an HTTPS POST with bearer auth and a JSON body containing `channel`, `to` and `message`. It must deduplicate sends on the `Idempotency-Key` header (invoice ID and local date), including when a provider responds after an HTTP timeout. Return a successful status only after recording provider acceptance. Failed or abandoned claims can retry with the same key. Run the Cron job in dry-run mode before configuring real delivery.

## Vercel deployment

Import the repository as a Next.js project with Node.js 22.x or later. Add the Supabase URL, publishable key and server-only secret to the environment. Deploy using the standard Next.js build. In Supabase Auth, set the Site URL to the production Vercel URL and configure email and phone OTP as described above. Register the production reminder endpoint with Vault. Hosted Auth delivery, Cron, Vercel and external provider delivery require their live credentials.

For a disposable phone test, deploy separately with a randomly generated server-only `SUPPLYLINE_PREVIEW_CODE` of at least 32 characters and no Supabase URL. The shared passcode lets a tester sign in as the seeded distributor or retailer. This runs on synthetic data in memory. Changes can reset when a function instance is recycled or another instance serves a request. Use Supabase for persistent pilot data and invited accounts.

## Install on a phone

Open your deployed HTTPS Supplyline URL on the phone. The local demo is available on the development computer at its loopback address.

- **iPhone:** In Safari, tap Share, then **Add to Home Screen**. Turn on **Open as Web App** if shown and tap **Add**.
- **Android:** In Chrome, open the browser menu and choose **Install**. Some versions place this under **Install and create shortcut** or **Add to Home screen**.

Tap the Supplyline icon to open the app in its own window. The launch URL sends signed-in users to their own workspace and opens sign-in for everyone else. Account access and ordering require an internet connection.

## Checks

```sh
npm run lint
npm test
npm run build
npm run test:e2e
```

The integration suite runs the SQL against a fresh embedded PostgreSQL instance and tests row isolation, price changes, cutoffs, retries, revisions, payment balances, reminder deduplication and CSV escaping. The Playwright suite starts the production build on port 3101 with an isolated seed and signs into staff and retailer browsers. It uses Microsoft Edge by default. Set `PLAYWRIGHT_CHANNEL=chrome` to use Chrome instead. No live messages are sent by these checks.


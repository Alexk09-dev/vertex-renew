# Vertex Renew

B2B software renewal manager. It tracks contracts, warns before notice deadlines, prepares a
strategy, drafts negotiation emails, and records the result. Nothing is ever sent to a vendor
without an explicit approval.

- Frontend: React + TypeScript + Tailwind (Vite)
- Backend: Supabase (Postgres + RLS, Auth, Storage, Edge Functions)
- AI: server-side only, through Edge Functions (`LLM_API_KEY` never reaches the browser)
- Languages: Slovak and English UI, drafts in SK/EN/CZ

There is **no demo mode and no sample data**. Every number on screen comes from database rows.

---

## 1. Local development

Requirements: Bun, Docker (for the Supabase CLI stack).

```bash
bun install
cp .env.example .env          # fill in the two VITE_ values
supabase start                # local Postgres, Auth, Storage, Functions on 127.0.0.1:54321
supabase db reset             # applies supabase/migrations/*
bun run dev                   # http://127.0.0.1:5183
```

`supabase status` prints the local `API URL`, `anon key` and `service_role key`.
Put the API URL and anon key in `.env`, then restart `bun run dev`.

Edge Function secrets for local runs:

```bash
supabase secrets set LLM_API_KEY=sk-... LLM_MODEL=gpt-4o-mini LLM_BASE_URL=https://api.openai.com/v1
supabase secrets set RESEND_API_KEY=re_... ALERT_FROM_EMAIL="Vertex Renew <alerts@your-domain.com>" APP_URL=http://127.0.0.1:5183
```

Run the tests:

```bash
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v ON_ERROR_STOP=1 -f supabase/tests/rls_test.sql
./scripts/smoke-test.sh http://127.0.0.1:54321 "$ANON_KEY" "$SERVICE_ROLE_KEY"
```

## 2. Supabase project setup

1. Create a project at https://supabase.com/dashboard. Save the project URL, the anon key and
   the service role key.
2. Install the CLI: `brew install supabase/tap/supabase` (or download the release binary).
3. Link and push the schema:

   ```bash
   supabase link --project-ref <project-ref>
   supabase db push
   ```

   `0001_init.sql` creates the schema, the triggers and RLS on every tenant table.
   `0002_storage.sql` creates the private `contract-documents` bucket and its policies.
   `0003_alerts_cron.sql` schedules the daily job.

4. Auth settings (Dashboard → Authentication):
   - Enable **Email** provider. Turn on **Confirm email** for production.
   - Set **Site URL** to your deployed frontend origin.
   - Add redirect URLs: `https://<your-domain>/`, `http://127.0.0.1:5183/` for local work.
   - Password sign-in and magic links both work. On signup the database trigger creates the
     company and makes the user its owner. An invited email joins the inviting company instead.

5. Enable Row Level Security verification:
   Dashboard → Database → Policies. Every table must show `RLS enabled`. The SQL test in
   `supabase/tests/rls_test.sql` proves that company B cannot read, insert or update company
   A rows.

## 3. Deploy Edge Functions

```bash
supabase functions deploy extract-contract
supabase functions deploy negotiation-strategy
supabase functions deploy draft-negotiation-message
supabase functions deploy analyze-vendor-reply
supabase functions deploy invite-member
supabase functions deploy delete-company
supabase functions deploy health --no-verify-jwt
supabase functions deploy renewal-alerts --no-verify-jwt
```

Secrets:

```bash
supabase secrets set \
  LLM_API_KEY=... LLM_MODEL=gpt-4o-mini LLM_BASE_URL=https://api.openai.com/v1 \
  RESEND_API_KEY=... ALERT_FROM_EMAIL="Vertex Renew <alerts@your-domain.com>" \
  APP_URL=https://your-app.example.com \
  CRON_SECRET="$(openssl rand -hex 24)" \
  SENTRY_DSN=https://<key>@o0.ingest.sentry.io/<project>
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are provided by the platform.

## 4. Schedule the daily alert job

`0003_alerts_cron.sql` schedules `renewal-alerts-daily` at 06:00 UTC when the Vault secrets
exist. Create them once:

```sql
select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
select vault.create_secret('<service_role_key>', 'service_role_key');
```

Then re-run the scheduling block (or the whole migration). Check the job:

```sql
select jobname, schedule, active from cron.job;
select * from cron.job_run_details order by start_time desc limit 5;
```

Deduplication uses `alert_log` with a unique key on `(contract_id, lead_days)`. A job that
runs twice, or a late run, cannot send the same alert twice.

To test by hand:

```bash
curl -X POST "https://<project>.supabase.co/functions/v1/renewal-alerts" \
  -H "Authorization: Bearer $CRON_SECRET"
```

## 5. Deploy the frontend (Vercel)

1. Import the repository in Vercel. Root directory: `vertex-renew` (if it is a subfolder).
2. Build command `bun run build`, output `dist`.
3. Environment variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_APP_VERSION` (optional, shown in the app)
   - `VITE_SENTRY_DSN` (optional, frontend error reporting)
4. `vercel.json` already rewrites all routes to `index.html` (the router uses paths).
5. Netlify works the same: `netlify.toml` sets the build and the SPA redirect.

## 6. Resend sender domain

1. Create a Resend account and add your domain under **Domains**.
2. Add the DNS records that Resend shows (SPF, DKIM, and DMARC if you use it). Wait for
   "Verified".
3. Set `ALERT_FROM_EMAIL` to an address on that domain, for example
   `Vertex Renew <alerts@your-domain.com>`.
4. Create an API key with sending permission and set `RESEND_API_KEY`.
5. Send a test: `curl -X POST .../renewal-alerts -H "Authorization: Bearer $CRON_SECRET"` with
   a contract whose notice deadline is exactly T-120/90/60/30/7.

## 7. Operations

- **Cost control**: each company has `llm_daily_limit` (default 100). Every AI call is counted
  in `llm_usage` with prompt and completion tokens. Above the limit the function returns
  `429 llm_daily_limit_reached`, and the UI explains it.
- **Error monitoring**: Edge Functions and the browser report to Sentry when `SENTRY_DSN` /
  `VITE_SENTRY_DSN` is set. Without a DSN errors are only logged.
- **Audit log**: imports, edits, deletions, strategy runs, approvals and sends are written to
  `events` and shown in the contract detail.
- **Data control**: Settings → Export all data (JSON). Settings → Delete company and all data
  removes rows, documents and auth users (owner only).
- **Privacy**: `/privacy` states that contract text is processed by an AI provider.

## 8. Acceptance flow

With an empty database:

1. Sign up with a company name. The trigger creates the company and the owner profile.
2. Import → paste an invoice, extract, review (low-confidence fields are highlighted), save.
3. Dashboard shows the contract and its notice deadline (red ≤30, orange ≤60, green later).
4. Open the contract → prepare strategy → generate a draft → edit → approve → copy or mailto.
5. Log the vendor reply → summary and counter draft appear in the message history.
6. Enter the final price and close the negotiation. Savings appear under Savings.
7. Sign up a second user with another company: it sees none of the first company's data.

## Structure

```
src/lib/            auth, store (Supabase data layer), AI client + validators, i18n, csv, monitoring
src/pages/          Dashboard, Contracts, ContractDetail, Import, Benchmarks, Savings, Settings, Auth, Privacy
src/components/     UI primitives, StrategyPanel, DraftPanel, ContractForm, CsvImport, FeedbackButton
supabase/migrations schema, RLS, storage, cron
supabase/functions/ Edge Functions (extract, strategy, draft, reply, invites, delete, health, alerts)
supabase/tests/     cross-company RLS test
scripts/            smoke test
```

Out of scope for v1, but kept addable: Gmail/Outlook sync, Slack approvals, accounting
integrations (Pohoda/Kros), automatic sending, vendor portal, billing.

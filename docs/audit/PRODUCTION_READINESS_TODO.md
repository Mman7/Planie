# Production readiness tracker

Assessment on 2026-12-01. Release remains gated on verifying the production destination and operator-side spend controls. Verification used the current working tree, Node 22 and Wrangler 4.167.0. Production data was not modified.

| ID | Severity and category | Affected area | Finding and impact | Fix, acceptance and verification | Status |
| --- | --- | --- | --- | --- | --- |
| ENV-01 | P1 Cloudflare | `apps/api/wrangler.jsonc`, release configuration | No tracked production D1 UUID or live deployment evidence. Wrong-target deploys or migration drift can affect customer data. | Verify account, DB UUID, Worker binding and migration ledger with the same release config. Prove local isolation and staging health. | Release operator |
| ENV-02 | P1 Cloudflare | API origin/auth config, web API URL, seed script | Local fallbacks in deployed config can break sign-in. A remote seed target can create fixtures outside local development. | Require HTTPS origins for public API requests, block remote seed targets and redirects, and verify the deployed frontend URL at release. Test bad URLs and healthy local startup. | Local implementation verified. Production frontend URL belongs to ENV-01. |
| ENV-03 | P2 Cloudflare | Wrangler secrets, Git and Google project | Live secret names, old Git history, model entitlement and provider connectivity lack verification. | Enumerate names only, use managed secrets, verify a staging provider request and review secret-scanner results. | Release operator |
| DB-01 | P2 Database | Inbox schema and task deletion | Stale task IDs leave broken historical links. | Keep items and read state, null task link on deletion, and cover upgrades and real API deletion. | Fixed locally in migration 0016. |
| DB-02 | P2 Database | Planning schema and write repositories | Individual FKs do not enforce every semantic project/member relationship. | Inventory historical rows, then add guards where all writers and cleanup paths can preserve them. Exercise shared-owner transfer and alternate writers. | Open |
| DB-03 / AUTH-01 | P1 Retention | Assistant conversations, messages, summaries and tool results | Historical project text could outlive access. | Retain records and restrict disclosure after access ends. Verify project deletion, membership revocation, search, retry and unrelated history. | Product approved retain-and-restrict. Implemented in the Assistant repository and migration 0017. |
| DB-04 | P2 Database | Dependency triggers and task project updates | Legacy edge rows are preserved and the dependency-side guards do not alone establish task-side project consistency. | Inspect a representative copy for scope/cycles and ensure task transfer stays consistent across writers. Run upgrade and write-guard tests. | Open |
| AI-01 | P1 AI cost | Transformation and Gemini adapters | Complete snapshots and absent default output caps and long timeouts allow excessive per-request work. The text adapter previously put the Gemini key in the request URL. | Reject oversized prompts before inference, set output and time caps, and pass the key in a request header. Cover the prompt boundary, retry deadline and header with fixtures. | Fixed locally. |
| AI-02 | P1 AI cost | Inference budget, provider project and onboarding | A per-account HTTP allowance cannot meter each paid provider attempt or aggregate usage across many accounts. | Apply the new shared 120/day allowance, then evaluate operation-specific and aggregate provider-attempt budgets and configure provider spend alerts. Verify concurrency and rollout limits in staging. | Daily cap tested locally. Aggregate and per-attempt controls open. |
| AI-03 | P2 AI reliability | Transformation endpoint, provider metrics | Retried generation can be billed twice. | Scope an idempotency key and lease, persist outcomes, and export sanitized usage metrics. Verify retries and timeouts with stubbed requests. | Provider events implemented. Transformation generation idempotency and production log export open. |
| AUTH-02 | P2 Authorization | HTTP security tests | Incomplete route-level ownership isolation regression matrix. | Run real-session two-user checks for reads, writes, dependency scope and proposal IDs. Verify project and task state remain consistent. | Required two-user matrix implemented and exercised locally. |
| AUTH-03 | P2 Security operations | Auth, response headers, release config | Live browser cookie and auth abuse settings are unverified. | Verify login/logout and cross-origin rules over staging HTTPS, cookie attributes, login throttling and debug configuration. | Release operator |

[Cloudflare environment](CLOUDFLARE_ENVIRONMENT_AUDIT.md) · [Database integrity](DATABASE_INTEGRITY_AUDIT.md) · [AI cost and security](AI_COST_SECURITY_AUDIT.md) · [Authorization and IDOR](AUTHORIZATION_IDOR_AUDIT.md)

## Verification

| Check | Command or procedure | Observed result |
| --- | --- | --- |
| API unit and D1 integration | `pnpm test:api` | 121 tests passed across 11 files. |
| Browser integration | `PLAYWRIGHT_BASE_URL=http://localhost:3000 pnpm --filter web test:e2e` on the running local Next server | 52 tests passed on desktop and mobile. These tests use route fixtures. |
| TypeScript | `pnpm typecheck:all` and `pnpm --filter web exec tsc --noEmit` | Passed. |
| ESLint | `pnpm lint` | Exited successfully with zero errors and one warning for the informational Worker usage event. |
| Build | `pnpm build` | Next build and Wrangler deployment dry run passed. |
| Local migrations | From `apps/api`, run `pnpm exec wrangler d1 migrations apply ai-project-planner-db --local --force --persist-to <isolated-dir> --config wrangler.jsonc`. | A new local database applied 0000 through 0017. `PRAGMA foreign_key_check` returned no rows. D1 integration also covered an upgrade with existing records. |
| Local Worker | From `apps/api`, run `pnpm exec wrangler dev --local --port 18887 --persist-to <isolated-dir> --config wrangler.jsonc`, then request `GET http://127.0.0.1:18887/api/health`. | Wrangler reported its D1 binding as local. Health returned 200 with the database connected. |
| Live Gemini and production state | Follow the account, migrations, secrets and staging connectivity steps in the environment audit. | Pending because the production destination and Gemini key's provider project were unverified. |

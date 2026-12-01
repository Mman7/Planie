# Cloudflare environment audit

## Configuration

| Area | Local | Production |
| --- | --- | --- |
| Worker | `pnpm dev:api` runs Wrangler with `apps/api/wrangler.jsonc`, port 8787 and local HTTP. | The deploy script uses the same entry point, compatibility date, and `nodejs_compat` flag. No named production environment is checked in. |
| D1 | `env.DB` resolves to the local Wrangler database. Migration script names the database and passes `--local`. The Drizzle Studio script is tooling outside the runtime binding. | Same binding name and migrations directory. The tracked configuration specifies the D1 name but omits a database UUID. A successful dry run establishes bundle and logical binding shape only. |
| Auth and origin | `BETTER_AUTH_URL` and `CORS_ORIGIN` default to localhost. The local secret file exists and is ignored. | Set the two URLs explicitly and configure `BETTER_AUTH_SECRET` via Worker secrets. Browser requests use credentialed fetch, so verify the actual frontend/API origin and cookie topology together. |
| Gemini | Server-side HTTPS requests use `GEMINI_API_KEY` with an optional `GEMINI_MODEL`. | Same path and names. No Workers AI binding or Neurons are involved. A model listed in the catalog still needs access from the configured provider project and support for the request's output mode. |
| Frontend | `NEXT_PUBLIC_API_URL` defaults to localhost. | Set the public API URL at build time. Auth and Gemini secrets have no frontend public-variable references. |

## Findings and verification

- **ENV-01 (P1)**. Establish a release configuration with a verified account and D1 UUID, then use that same configuration to list migrations, build, and deploy. The repository cannot establish the currently deployed UUID, migration state, or secret names. A wrong account or database would compromise data isolation. No remote migration, deployment, or production write was performed.
- **ENV-02 (P1)**. Public API requests now require both configured origins to be explicit HTTPS origins, and the seed script rejects non-loopback targets and redirects. The local API health smoke test returned HTTP 200 on an isolated Wrangler instance. The external seed target test exited before issuing a request. Set and verify the deployed web API URL separately.
- **ENV-03 (P2)**. The sign-in/AI secrets are declared required, and the working-tree ignore check covered the local secret paths. Only the example is tracked at HEAD among conventional dotenv filenames. This is a path check, with historical-secret scanning and verification of the live secret inventory still outstanding. The app returns a sanitized AI configuration error if the provider receives no usable key.
- **Baseline**. Wrangler 4.167.0 Worker dry run passed with the logical `DB` binding. The API suite passed 113 tests against local Miniflare fixtures. A dry run does not establish resource ownership, live secrets, remote migration parity, or a successful Gemini call.

## Release verification

1. In the authenticated target account, confirm the Worker name, expected D1 UUID, and preview isolation with `wrangler whoami` and `wrangler d1 info <expected-name>`. Verify the actual Worker binding against the dashboard or release configuration. Confirm that local Wrangler is running without remote binding mode.
2. Run `wrangler d1 migrations list <expected-name> --remote --config <release-config>` and compare with `wrangler d1 migrations list ai-project-planner-db --local --config wrangler.jsonc` from `apps/api`. Before any release migration, verify the candidate migration order and integrity on a representative isolated copy. A release operator applies remote migrations only after that review.
3. Use `wrangler secret list --config <release-config>` to check names only. Verify the public frontend and API HTTPS origins through the release config. Issue `GET /api/health` on staging. Then use the staging web app to log in, open a project and run **Settings → AI provider → Check connection**. Verify an AI attempt event and keep AI debug output disabled in the deployed environment. Live Gemini was not called because the identity of the configured provider project was unverified.

[Wrangler configuration](https://developers.cloudflare.com/workers/wrangler/configuration/) · [D1 migration behavior](https://developers.cloudflare.com/d1/reference/migrations/) · [Local data isolation](https://developers.cloudflare.com/workers/local-development/local-data/) · [Gemini model documentation](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite)

# AI Project Planner

AI Project Planner is a pnpm monorepo containing a Next.js frontend, a Cloudflare Workers API, a Cloudflare D1 database, and shared TypeScript packages.

## Prerequisites

- Node.js 22.13 or later (Node 22 line; recommended for all workspaces)
- pnpm 10
- Wrangler (already installed as an API workspace development dependency)

Check your pnpm version:

```bash
pnpm --version
```

## Install Dependencies

Run this from the project root:

```bash
pnpm install
```

## Configure API Environment Variables

Copy the example configuration file.

PowerShell:

```powershell
Copy-Item apps/api/.dev.vars.example apps/api/.dev.vars
```

macOS/Linux:

```bash
cp apps/api/.dev.vars.example apps/api/.dev.vars
```

Then edit `apps/api/.dev.vars` and set a random `BETTER_AUTH_SECRET`:

```dotenv
BETTER_AUTH_SECRET="replace-with-a-random-local-secret"
BETTER_AUTH_URL="http://localhost:8787"
CORS_ORIGIN="http://localhost:3000"
GEMINI_API_KEY="your-gemini-api-key"
# Optional; defaults to gemini-3.5-flash-lite
GEMINI_MODEL="gemini-3.5-flash-lite"
```

`.dev.vars` is for local development only and must not be committed to Git.
For production, configure `GEMINI_API_KEY` with `wrangler secret put GEMINI_API_KEY`.
Set the optional `GEMINI_MODEL` Worker variable in `apps/api/wrangler.jsonc` or the Cloudflare dashboard.

## Initialize the Local Database

Run this from the project root on the first setup or whenever migration files change:

```bash
pnpm db:migrate:local
```

If you change the database schema, generate a migration first:

```bash
pnpm db:generate
pnpm db:migrate:local
```

## Start the Development Environment

Open two terminals and keep both processes running.

Terminal 1, start the API:

```bash
pnpm dev:api
```

API default URL: <http://localhost:8787>

Terminal 2, start the web app:

```bash
pnpm dev:web
```

Web default URL: <http://localhost:3000>

API health check: <http://localhost:8787/api/health>

## Planie Mobile

The Android and iOS app in `apps/mobile` uses Expo, React Native, TypeScript, Expo Router and NativeWind. It connects to the existing Hono API and uses Better Auth for email and password sessions.

Run `pnpm dev:mobile` from the repository root to start Metro. See the [mobile setup guide](docs/development/MOBILE_SETUP.md) for installation, development builds, device networking and verification.

## Common Commands

```bash
# Start the frontend
pnpm dev:web

# Start the API
pnpm dev:api

# Run API tests
pnpm test:api

# Type-check all workspaces
pnpm typecheck:all
pnpm --filter web exec tsc --noEmit

# Check code style
pnpm lint

# Automatically fix code style issues
pnpm lint:fix

# Build all workspaces
pnpm build

# Open the Drizzle database management interface
pnpm db:studio

# Create a reusable local test account and sample projects
pnpm db:seed

# Remove only matching demo projects created by the seed script
pnpm db:seed:cleanup

# Generate the Postman collection
pnpm postman:generate
```

The generated collection is written to `postman/ai-project-planner.postman_collection.json`.
The OpenAPI source for the collection is `postman/openapi.yaml`; update it when API routes change.
Import this file into Postman, set the `baseUrl` variable if needed, and replace the
`projectId`, `phaseId`, and `taskId` variables with IDs from your local data.

The local seed account is `demo@ai-project-planner.local` with password `DemoPlanner123!`.
Run `API_URL=http://localhost:8787 pnpm db:seed` to target a different API URL. On PowerShell,
use `$env:API_URL="http://localhost:8787"` before running the command.
`pnpm db:seed:cleanup` uses the same API URL and seed-account environment variables. It deletes only projects whose names and descriptions match this repository's demo seed records for that account; it does not wipe the account or the whole database.

## Project Structure

```text
apps/web              Next.js frontend
apps/api              Cloudflare Workers + Hono API
packages/database     Drizzle schema and D1 migrations
packages/shared       Shared types and schemas
packages/ai           AI capabilities
packages/scheduling-engine
                      Project scheduling engine
docs                  Architecture, design, and technology docs
```

## Documentation

- [AI system overview](docs/ai-system-overview.md) — end-to-end frontend, API, provider, proposal, and apply flow for each AI feature.
- [AI agent data flow](docs/ai-agent-data-flow.md) — request, proposal, client review, confirmation, and persistence flow.
- [AI behavior and prompts](docs/ai-agent-behavior-and-prompts.md) — operation rules, recommended prompts, target resolution, and validation.

- [API reference](docs/api-reference.md) — routes, authentication, response format, and request examples.
- [AI features and development](docs/ai-development.md) — AI project transformations and playground.
- [AI data pipeline](docs/ai-data-pipeline.md) — how AI context is prepared, bounded, validated, and applied.
- [Assistant](docs/assistant.md) — conversations, tools, and confirmation workflows.
- [Inbox](docs/inbox.md) — notifications, reminder delivery, and dashboard activity.
- [Project collaboration](docs/project-collaboration.md) — access roles, invitations, and ownership transfer.
- [Project templates](docs/project-templates.md) — built-in starters, saved templates, and project copies.
- [Scheduling engine](docs/scheduling-engine.md) — dependencies, working time, and Assistant schedule calculations.
- [Shared event stream reader](docs/event-stream.md) — SSE framing, streaming behavior, and consumer responsibilities.
- [Settings and account](docs/settings-and-account.md) — browser preferences, sessions, and account deletion.
- [Architecture rules](docs/architecture-rules.md) — package boundaries and code organization.
- [File architecture](docs/file-architectures.md) — responsibilities by folder and module.
- [Design brief](docs/design.md) — product UI direction and screen requirements.
- [Tech stack](docs/techstack.md) — technology choices and architecture principles.
- [Project audit](docs/audit/PROJECT_AUDIT_TODO.md) — findings, verification, and follow-up tasks.
- [Production readiness tracker](docs/audit/PRODUCTION_READINESS_TODO.md) — security and release checks.

## Production Build and Deployment

Build all workspaces:

```bash
pnpm build
```

Deploy the API to Cloudflare:

```bash
pnpm --filter api deploy
```

Before deploying, configure `BETTER_AUTH_SECRET` and `GEMINI_API_KEY` as Worker secrets. Set `BETTER_AUTH_URL` to the public API URL, `CORS_ORIGIN` to the exact web app origin, and `NEXT_PUBLIC_API_URL` at frontend build time. For local web development on an alternate port, update `CORS_ORIGIN` to match before starting the API.

Verify the production account and D1 binding UUID using the release configuration, then apply pending migrations before releasing the updated Worker. Migration `0015` installs a per-account AI budget table and dependency write guards. Migration `0016` adds a daily AI allowance and detaches notifications from deleted tasks. Migration `0017` tracks the project associated with an Assistant title so revoked users cannot retrieve it. Existing title records with unknown project context are retained and show a restricted placeholder until renamed. Review the [release checks](docs/audit/CLOUDFLARE_ENVIRONMENT_AUDIT.md) on a representative isolated database copy.

Release the API before the updated frontend so the combined project plan endpoint is available. After release, check `/api/health` and confirm that a signed-in user can open a project from the configured web origin.

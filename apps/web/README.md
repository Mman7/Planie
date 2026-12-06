# Planie Web

The Web application is the Next.js frontend in this pnpm monorepo. Complete the
repository setup in the root [README](../../README.md) before starting the app.

## Development

From the repository root, start the API and database first, then start Web in
another terminal:

```powershell
pnpm db:migrate:local
pnpm dev:api
pnpm dev:web
```

Open <http://localhost:3000> in a browser. The API health check is available at
<http://localhost:8787/api/health>.

To run the Web workspace directly, use:

```powershell
pnpm --filter web dev
```

For type checking and browser tests, see the commands in the root README and
the Web Playwright configuration.

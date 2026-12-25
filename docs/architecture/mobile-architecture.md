# Mobile app architecture

The Planie Mobile app lives in `apps/mobile`. It is an Expo Router and React Native
client of the existing Hono API; it shares API data and domain types with the web
app, but has its own navigation, native session storage, and UI components. Start
the app with the [mobile setup guide](../development/MOBILE_SETUP.md).

## Navigation and startup

`app/` contains route files and layouts. The root layout in
[`_layout.tsx`](../../apps/mobile/app/_layout.tsx) installs providers, checks the
Better Auth session, and protects authenticated routes. A session that is still
loading or cannot be checked is shown as a blocking state; it does not expose the
authenticated tabs. The tab layout groups Dashboard, Projects, Inbox, Assistant,
and Settings. Project routes cover project details, task details, creation,
templates, and invitations.

Keep route files small: they should connect a URL to a feature screen. Put feature
behavior under `src/features/` and shared visual primitives under `src/components/`.

## Feature ownership

| Feature | Owns | Main entry points |
| --- | --- | --- |
| `auth` | Sign-in forms, session query, auth-aware navigation | `hooks/useSession.ts`, `services/session.ts` |
| `dashboard` | Workspace metrics, recent projects, upcoming tasks | `components/DashboardScreen.tsx` |
| `projects` | Project list and editing, plans, phases, tasks, milestones, dependencies, templates, timeline, and board | `services/`, `hooks/`, `components/` |
| `inbox` | Inbox items, read state, activity/reminder refresh | `services/inbox.ts`, `components/InboxScreen.tsx` |
| `assistant` | Conversations, messages, and proposal decisions | `services/assistant.ts`, `components/AssistantScreen.tsx` |
| `settings` | Account actions and local display preferences | `services/account.ts`, `hooks/` |

Feature folders own their API schemas and feature-specific query/mutation logic.
Cross-feature UI belongs in `src/components/`; app-wide providers and shared
network/session infrastructure belong in `src/providers/` and `src/lib/`.

## API and session flow

Business requests go through `src/lib/api/authed.ts` and `client.ts`. The client
validates the configured API origin, sends requests only under `/api/`, decodes
the common success/error envelopes, validates response data with Zod, and maps
network, timeout, cancellation, HTTP, and malformed-response failures to
`ApiError`. Query functions should pass TanStack Query's `AbortSignal` through to
the request when supported.

The Better Auth Expo client stores the session cookie in SecureStore. The
authenticated request helper obtains that cookie and attaches it to API calls;
browser cookie credentials are deliberately not relied upon. Session state is
rechecked on app foreground. When a session is rejected, private cached data is
cleared before protected navigation is removed. See
[`session.ts`](../../apps/mobile/src/features/auth/services/session.ts) and
[`authed.ts`](../../apps/mobile/src/lib/api/authed.ts) for the implementation.

## State and data ownership

- TanStack Query owns remote project, plan, inbox, assistant, and session data.
- Mutations update or invalidate the related query keys so screens converge on
  the server result.
- Zustand is reserved for small local display preferences; it is not a second
  cache for API records.
- React Hook Form and Zod handle auth form state and validation.
- `@repo/shared` supplies shared project and task domain values and calculations.

Avoid copying server records into local stores. Keep derived values, such as
dashboard counts or timeline positions, derived from query data and feature
utilities.

## Adding or changing a feature

1. Add or update the typed API operation and Zod response schema in the owning
   feature's `services/` folder. Use `authedRequest` or
   `authedVoidRequest`; do not call `fetch` from a screen.
2. Put query keys, query functions, and mutations in a feature hook or a small
   feature component when they are only used there. Pass cancellation signals to
   read requests.
3. Invalidate or update the affected query data after a successful mutation.
   Keep private query entries marked with `meta: { private: true }` so session
   cleanup can remove them.
4. Add route wiring under `app/` and keep the screen implementation in
   `src/features/<feature>/components/`.
5. Reuse shared domain rules from `@repo/shared` where available. The API remains
   authoritative for permissions and business validation.

The API endpoints and shared response behavior are documented in the
[API reference](../api/api-reference.md). For local device networking and native
authentication setup, use the [mobile setup guide](../development/MOBILE_SETUP.md).

## Verification

Run the Mobile workspace checks from the repository root:

```powershell
pnpm --filter mobile typecheck
pnpm --filter mobile lint
pnpm --filter mobile test
```

Use a development build for full Better Auth and deep-link verification. See the
setup guide for Android and iOS prerequisites and API-origin configuration.

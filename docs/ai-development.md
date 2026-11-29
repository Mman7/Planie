# Gemini AI Development Guide

The API playground provides authenticated text generation through Google's Gemini API. It is a foundation for future AI features and does not generate projects, phases, tasks, schedules, or chat responses.

## Configure Gemini

1. Obtain a Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey).
2. Copy the local Worker variables:

```powershell
Copy-Item apps/api/.dev.vars.example apps/api/.dev.vars
```

3. Set `GEMINI_API_KEY` in `apps/api/.dev.vars`. Keep this file local; it is ignored by Git.
4. For production, configure the Worker secret:

```bash
npx wrangler secret put GEMINI_API_KEY
```

`GEMINI_MODEL` is optional. The server defaults to `gemini-2.5-flash` and clients cannot choose a model per request.

## Run Locally

From the repository root:

```bash
pnpm db:migrate:local
pnpm dev:api
```

The API runs at `http://localhost:8787`. The endpoint requires the Better Auth session cookie from a signed-in user.

## Call the Playground

```http
POST http://localhost:8787/api/ai/playground
Content-Type: application/json

{
  "prompt": "Explain what a TypeScript interface is.",
  "systemInstruction": "You are an experienced TypeScript teacher.",
  "temperature": 0.7,
  "maxOutputTokens": 1024
}
```

Successful responses use the standard API envelope:

```json
{
  "success": true,
  "data": {
    "text": "A TypeScript interface defines...",
    "model": "gemini-2.5-flash"
  }
}
```

## Tests and Model Changes

Run the API tests with `pnpm test:api`. To change the model without changing business logic, set `GEMINI_MODEL` in the Worker environment after confirming the model is supported by the Gemini API.

The official `@google/genai` SDK is bundled for the Worker runtime. The provider uses the SDK's fetch-based API, a bounded request timeout, and one retry only for transient 5xx responses. API keys stay in Worker bindings and are never returned or logged.

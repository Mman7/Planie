import type { D1Database } from "@cloudflare/workers-types";
import { ConfigurationError } from "../lib/errors";

export type Bindings = {
  DB: D1Database;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL?: string;
  CORS_ORIGIN?: string;
  GEMINI_API_KEY: string;
  GEMINI_MODEL?: string;
  AI_DEBUG_ENABLED?: string;
};

export type AppVariables = {
  requestId: string;
  validatedJson: unknown;
};

export type AppEnv = {
  Bindings: Bindings;
  Variables: AppVariables;
};

function isLoopback(hostname: string) {
  return ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
}

function isPublicHttpsOrigin(value: string | undefined) {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.origin === value && !isLoopback(url.hostname);
  } catch {
    return false;
  }
}

export function assertPublicApiConfiguration(env: Bindings, requestUrl: string) {
  if (isLoopback(new URL(requestUrl).hostname)) return;
  if (!isPublicHttpsOrigin(env.BETTER_AUTH_URL) || !isPublicHttpsOrigin(env.CORS_ORIGIN)) {
    throw new ConfigurationError(
      "API_ORIGIN_NOT_CONFIGURED",
      "The API and web origins must be configured as HTTPS origins",
    );
  }
}

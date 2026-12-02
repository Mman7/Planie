import { z } from "zod";
import { getSessionCookie } from "@/lib/auth/client";
import { apiRequest } from "./client";

type AuthedOptions = {
  signal?: AbortSignal;
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  timeoutMs?: number;
};

export async function authedRequest<T>(
  path: `/api/${string}`,
  schema: z.ZodType<T>,
  options: AuthedOptions = {},
): Promise<T> {
  return apiRequest(path, schema, {
    ...options,
    cookie: await getSessionCookie(),
  });
}

export async function authedVoidRequest(
  path: `/api/${string}`,
  options: AuthedOptions = {},
): Promise<void> {
  await apiRequest(path, z.undefined(), {
    ...options,
    cookie: await getSessionCookie(),
  });
}

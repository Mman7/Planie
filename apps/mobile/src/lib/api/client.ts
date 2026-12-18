import { z } from "zod";
import { getApiOrigin } from "./config";

type ErrorKind = "configuration" | "timeout" | "cancelled" | "network" | "http" | "response";

export class ApiError extends Error {
  constructor(
    readonly kind: ErrorKind,
    message: string,
    readonly status?: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type RequestOptions = {
  signal?: AbortSignal;
  cookie?: string;
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  timeoutMs?: number;
};

const errorEnvelope = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});
const successEnvelope = z.object({ success: z.literal(true), data: z.unknown() });

function logResponseValidationFailure(
  response: Response,
  payload: unknown,
  envelope: ReturnType<typeof successEnvelope.safeParse>,
  data: ReturnType<z.ZodType["safeParse"]>,
) {
  if (!__DEV__) return;
  console.error("[API response validation failed]", {
    status: response.status,
    payload,
    envelopeIssues: envelope.success ? undefined : envelope.error.issues,
    dataIssues: data.success
      ? undefined
      : data.error.issues.map((issue) => ({
          path: issue.path.join("."),
          code: issue.code,
          message: issue.message,
        })),
  });
}

function requestUrl(path: `/api/${string}`) {
  try {
    const origin = getApiOrigin();
    const url = new URL(path, origin);
    if (url.origin !== origin || !url.pathname.startsWith("/api/")) {
      throw new Error("Request path must be under /api/.");
    }
    return url.href;
  } catch (error) {
    throw new ApiError(
      "configuration",
      error instanceof Error ? error.message : "Invalid API origin.",
    );
  }
}

async function readPayload(response: Response): Promise<unknown> {
  const body = await response.text();
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return undefined;
  }
}

function decodeResponse<T>(response: Response, payload: unknown, schema: z.ZodType<T>): T {
  if (!response.ok) {
    const failure = errorEnvelope.safeParse(payload);
    throw new ApiError(
      "http",
      failure.data?.error.message ?? `Request failed (HTTP ${String(response.status)}).`,
      response.status,
      failure.data?.error.code,
    );
  }
  const envelope = successEnvelope.safeParse(payload);
  const data = schema.safeParse(envelope.data?.data);
  if ((!envelope.success && response.status !== 204) || !data.success) {
    logResponseValidationFailure(response, payload, envelope, data);
    throw new ApiError(
      "response",
      "The Planie API returned an unexpected response.",
      response.status,
    );
  }
  return data.data;
}

function jsonRequest(options: RequestOptions) {
  const headers = new Headers({ Accept: "application/json" });
  if (options.cookie) {
    headers.set("Cookie", options.cookie);
  }
  const body = options.body === undefined ? undefined : JSON.stringify(options.body);
  if (body !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  return { headers, body };
}

function requestFailure(error: unknown, timedOut: boolean, callerSignal?: AbortSignal) {
  if (error instanceof ApiError) {
    return error;
  }
  if (callerSignal?.aborted) {
    return new ApiError("cancelled", "The request was cancelled.");
  }
  if (timedOut) {
    return new ApiError("timeout", "The Planie API took too long to respond.");
  }
  return new ApiError("network", "Could not reach the Planie API.");
}

export async function apiRequest<T>(
  path: `/api/${string}`,
  schema: z.ZodType<T>,
  options: RequestOptions = {},
): Promise<T> {
  const url = requestUrl(path);
  const { headers, body } = jsonRequest(options);
  const controller = new AbortController();
  const cancel = () => {
    controller.abort();
  };
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    cancel();
  }, options.timeoutMs ?? 10_000);
  options.signal?.addEventListener("abort", cancel);
  try {
    if (options.signal?.aborted) {
      throw new ApiError("cancelled", "The request was cancelled.");
    }
    const response = await fetch(url, {
      headers,
      method: options.method ?? "GET",
      body,
      signal: controller.signal,
      credentials: "omit",
    });
    return decodeResponse(response, await readPayload(response), schema);
  } catch (error) {
    throw requestFailure(error, timedOut, options.signal);
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", cancel);
  }
}

import { z } from "zod";
import { apiRequest } from "./client";
import { parseApiOrigin } from "./config";

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_URL = "https://api.example.test";
});

afterEach(() => {
  jest.restoreAllMocks();
  delete process.env.EXPO_PUBLIC_API_URL;
});

it("accepts an HTTPS origin or local debug HTTP", () => {
  expect(parseApiOrigin("https://api.example.test/")).toBe("https://api.example.test");
  expect(parseApiOrigin("http://127.0.0.1:8787", true)).toBe("http://127.0.0.1:8787");
  expect(() => parseApiOrigin(undefined)).toThrow();
  expect(() => parseApiOrigin("https://api.example.test/api")).toThrow();
  expect(() => parseApiOrigin("http://192.168.1.5:8787", true)).toThrow();
  expect(() => parseApiOrigin("http://127.0.0.1:8787")).toThrow();
});

it("decodes the typed health envelope", async () => {
  jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { status: "healthy" } })),
    );
  await expect(apiRequest("/api/health", z.object({ status: z.string() }))).resolves.toEqual({
    status: "healthy",
  });
});

it("preserves the backend error code and HTTP status", async () => {
  jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(
      new Response(
        JSON.stringify({ success: false, error: { code: "UNAUTHORIZED", message: "Sign in." } }),
        { status: 401 },
      ),
    );
  await expect(apiRequest("/api/health", z.unknown())).rejects.toMatchObject({
    kind: "http",
    status: 401,
    code: "UNAUTHORIZED",
  });
});

it("preserves structured transformation failure details", async () => {
  jest.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(
      JSON.stringify({
        success: false,
        error: {
          code: "STALE_PROPOSAL",
          category: "CONCURRENCY_CONFLICT",
          message: "Project changed.",
          recoverable: false,
          retryAttempted: false,
          suggestedAction: "Generate a new proposal.",
        },
      }),
      { status: 409 },
    ),
  );
  await expect(apiRequest("/api/health", z.unknown())).rejects.toMatchObject({
    code: "STALE_PROPOSAL",
    category: "CONCURRENCY_CONFLICT",
    recoverable: false,
    retryAttempted: false,
    suggestedAction: "Generate a new proposal.",
    message: "Project changed. Generate a new proposal.",
  });
});

it("rejects malformed success responses and classifies connection errors", async () => {
  const mock = jest.spyOn(globalThis, "fetch");
  mock.mockResolvedValueOnce(new Response("not JSON"));
  await expect(apiRequest("/api/health", z.unknown())).rejects.toMatchObject({ kind: "response" });
  mock.mockRejectedValueOnce(new TypeError("Network request failed"));
  await expect(apiRequest("/api/health", z.unknown())).rejects.toMatchObject({ kind: "network" });
});

it("does not start an already cancelled request", async () => {
  const controller = new AbortController();
  controller.abort();
  const fetch = jest.spyOn(globalThis, "fetch");
  await expect(
    apiRequest("/api/health", z.unknown(), { signal: controller.signal }),
  ).rejects.toMatchObject({ kind: "cancelled" });
  expect(fetch).not.toHaveBeenCalled();
});

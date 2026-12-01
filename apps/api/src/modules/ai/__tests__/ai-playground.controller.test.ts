import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { D1Database } from "@cloudflare/workers-types";
import type { AppEnv } from "../../../config/env";
import { UnauthorizedError } from "../../../lib/errors";
import { errorMiddleware } from "../../../middleware/error.middleware";

const requireUserId = vi.hoisted(() => vi.fn());
const generate = vi.hoisted(() => vi.fn());
const createGeminiProvider = vi.hoisted(() => vi.fn(() => ({ generateText: generate })));
const createAiPlaygroundService = vi.hoisted(() => vi.fn(() => ({ generate })));

vi.mock("../../auth/auth.session", () => ({ requireUserId }));
vi.mock("../providers/gemini/gemini.provider", () => ({ createGeminiProvider }));
vi.mock("../services/ai-playground.service", () => ({ createAiPlaygroundService }));
vi.mock("../ai-inference-limit", () => ({ requireInferenceBudget: vi.fn() }));

import { generatePlaygroundText } from "../controllers/ai-playground.controller";

const env: AppEnv["Bindings"] = {
  DB: {} as unknown as D1Database,
  BETTER_AUTH_SECRET: "test-secret",
  GEMINI_API_KEY: "test-key",
};

function makeApp() {
  const app = new Hono<AppEnv>();
  app.post("/playground", generatePlaygroundText);
  app.onError(errorMiddleware);
  return app;
}

describe("generatePlaygroundText", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireUserId.mockResolvedValue("user-1");
    generate.mockResolvedValue({ text: "Generated", model: "gemini-2.5-flash" });
  });

  it("returns a successful generated response", async () => {
    const response = await makeApp().request(
      "/playground",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ prompt: "Explain interfaces" }),
      },
      env,
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      data: { text: "Generated", model: "gemini-2.5-flash" },
    });
  });

  it("returns a validation error for an invalid request", async () => {
    const response = await makeApp().request(
      "/playground",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ prompt: "" }),
      },
      env,
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "VALIDATION_ERROR" },
    });
  });

  it("returns an authentication error for an unauthenticated request", async () => {
    requireUserId.mockRejectedValueOnce(new UnauthorizedError());
    const response = await makeApp().request(
      "/playground",
      { method: "POST", body: JSON.stringify({ prompt: "Hello" }) },
      env,
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "UNAUTHORIZED" },
    });
  });
});

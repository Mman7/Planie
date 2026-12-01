import { describe, expect, it, vi } from "vitest";
import { createGeminiProvider, GeminiProviderError } from "../providers/gemini/gemini.provider";
import type { AIProviderAttempt } from "../types/ai.types";

describe("createGeminiProvider", () => {
  it("sends the key in a header and applies a default output budget across retries", async () => {
    const originalFetch = globalThis.fetch;
    const mockedFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(
        Response.json({
          candidates: [{ content: { parts: [{ text: "Bounded output" }] } }],
          usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 2, totalTokenCount: 12 },
        }),
      );
    globalThis.fetch = mockedFetch;
    try {
      const onAttempt = vi.fn<(attempt: AIProviderAttempt) => void>();
      const provider = createGeminiProvider({ apiKey: "fixture-key", onAttempt });
      await expect(provider.generateText({ prompt: "Summarize" })).resolves.toMatchObject({
        text: "Bounded output",
      });
      expect(mockedFetch).toHaveBeenCalledTimes(2);
      const [url, request] = mockedFetch.mock.calls[0] ?? [];
      const retry = mockedFetch.mock.calls[1]?.[1];
      if (typeof url !== "string" || typeof request?.body !== "string") {
        throw new Error("Expected the Gemini URL and JSON request body");
      }
      expect(new URL(url).search).toBe("");
      expect(new Headers(request.headers).get("x-goog-api-key")).toBe("fixture-key");
      expect(request.redirect).toBe("manual");
      expect(JSON.parse(request.body)).toMatchObject({
        generationConfig: { maxOutputTokens: 2048 },
      });
      expect(request.signal).toBeDefined();
      expect(retry?.signal).toBe(request.signal);
      expect(onAttempt).toHaveBeenCalledTimes(2);
      expect(onAttempt.mock.calls.map(([attempt]) => attempt)).toMatchObject([
        { status: "error", errorCategory: "UNAVAILABLE" },
        { status: "success", usage: { inputTokens: 10, outputTokens: 2, totalTokens: 12 } },
      ]);
      expect(JSON.stringify(onAttempt.mock.calls)).not.toContain("fixture-key");
      expect(JSON.stringify(onAttempt.mock.calls)).not.toContain("Summarize");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("generates text with the configured model and request options", async () => {
    const generateContent = vi.fn().mockResolvedValue({ text: "  Generated text  " });
    const provider = createGeminiProvider({
      apiKey: "test-key",
      model: "test-model",
      generateContent,
    });

    await expect(
      provider.generateText({
        prompt: "Explain interfaces",
        systemInstruction: "Teach clearly",
        temperature: 0.7,
        maxOutputTokens: 100,
      }),
    ).resolves.toEqual({ text: "Generated text", model: "test-model" });
    expect(generateContent).toHaveBeenCalledWith({
      model: "test-model",
      contents: "Explain interfaces",
      config: {
        systemInstruction: "Teach clearly",
        temperature: 0.7,
        maxOutputTokens: 100,
      },
    });
  });

  it("rejects an empty model response", async () => {
    const provider = createGeminiProvider({
      apiKey: "test-key",
      generateContent: vi.fn().mockResolvedValue({ text: " " }),
    });

    await expect(provider.generateText({ prompt: "Hello" })).rejects.toMatchObject({
      code: "EMPTY_RESPONSE",
    });
  });

  it.each([
    [401, "AUTHENTICATION"],
    [429, "RATE_LIMITED"],
  ] as const)("maps provider status %s", async (status, code) => {
    const provider = createGeminiProvider({
      apiKey: "test-key",
      generateContent: vi.fn().mockRejectedValue({ status }),
    });

    await expect(provider.generateText({ prompt: "Hello" })).rejects.toMatchObject({ code });
  });

  it("maps unexpected provider failures safely", async () => {
    const provider = createGeminiProvider({
      apiKey: "test-key",
      generateContent: vi.fn().mockRejectedValue(new Error("private provider detail")),
    });

    await expect(provider.generateText({ prompt: "Hello" })).rejects.toEqual(
      expect.objectContaining({
        name: "GeminiProviderError",
        code: "UNKNOWN",
        message: "The AI provider request failed",
      }),
    );
  });

  it("falls back to the next model when the configured model is unavailable", async () => {
    const generateContent = vi
      .fn()
      .mockRejectedValueOnce({ status: 503 })
      .mockRejectedValueOnce({ status: 503 })
      .mockResolvedValueOnce({ text: "Backup text" });
    const provider = createGeminiProvider({
      apiKey: "test-key",
      model: "primary-model",
      generateContent,
    });

    await expect(provider.generateText({ prompt: "Hello" })).resolves.toEqual({
      text: "Backup text",
      model: "gemini-3.5-flash-lite",
    });
    expect(generateContent).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({
        model: "gemini-3.5-flash-lite",
      }),
    );
  });

  it("times out a provider request", async () => {
    const timeoutError = new Error("request timed out");
    timeoutError.name = "TimeoutError";
    const provider = createGeminiProvider({
      apiKey: "test-key",
      generateContent: () => Promise.reject(timeoutError),
    });

    await expect(provider.generateText({ prompt: "Hello" })).rejects.toMatchObject({
      code: "TIMEOUT",
    });
  });

  it("reports missing API key without making a provider call", async () => {
    const provider = createGeminiProvider({});

    await expect(provider.generateText({ prompt: "Hello" })).rejects.toBeInstanceOf(
      GeminiProviderError,
    );
    await expect(provider.generateText({ prompt: "Hello" })).rejects.toMatchObject({
      code: "CONFIGURATION",
    });
  });
});

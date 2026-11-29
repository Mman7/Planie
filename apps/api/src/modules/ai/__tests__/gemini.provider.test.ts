import { describe, expect, it, vi } from "vitest";
import { createGeminiProvider, GeminiProviderError } from "../providers/gemini/gemini.provider";

describe("createGeminiProvider", () => {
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

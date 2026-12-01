import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createStructuredGeminiProvider } from "../providers/gemini/gemini.provider";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createStructuredGeminiProvider", () => {
  it("uses JSON structured output and keeps the key in a header", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '{"answer":"ready"}' }] } }],
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const provider = createStructuredGeminiProvider({
      apiKey: "private-key",
      model: "gemini-3.5-flash-lite",
    });

    await expect(
      provider.generateStructuredOutput({
        prompt: "Return an answer",
        schema: { type: "OBJECT" },
        parse: (value) => z.object({ answer: z.string() }).parse(value),
      }),
    ).resolves.toEqual({ answer: "ready" });

    const [url, request] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).not.toContain("private-key");
    expect(new Headers(request.headers).get("x-goog-api-key")).toBe("private-key");
    expect(request.redirect).toBe("manual");
    expect(JSON.parse(request.body as string)).toMatchObject({
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: { type: "OBJECT" },
      },
    });
  });

  it("rejects a provider redirect without sending another request", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.redirect("https://example.test/", 307));
    vi.stubGlobal("fetch", fetchMock);
    const provider = createStructuredGeminiProvider({ apiKey: "private-key" });
    await expect(
      provider.generateStructuredOutput({
        prompt: "Return JSON",
        schema: {},
        parse: (value) => value,
      }),
    ).rejects.toMatchObject({ code: "UNAVAILABLE" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    [401, "AUTHENTICATION"],
    [429, "RATE_LIMITED"],
  ] as const)("maps provider status %s safely", async (status, code) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status })));
    const provider = createStructuredGeminiProvider({ apiKey: "private-key" });
    await expect(
      provider.generateStructuredOutput({
        prompt: "Return JSON",
        schema: {},
        parse: (value) => value,
      }),
    ).rejects.toMatchObject({ code });
  });

  it("rejects malformed structured output", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: "not JSON" }] } }],
          }),
          { status: 200 },
        ),
      ),
    );
    const provider = createStructuredGeminiProvider({ apiKey: "private-key" });
    await expect(
      provider.generateStructuredOutput({
        prompt: "Return JSON",
        schema: {},
        parse: (value) => value,
      }),
    ).rejects.toMatchObject({ name: "AIProviderError", code: "INVALID_OUTPUT" });
  });

  it("falls back to the stable model when a configured model is unavailable", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 404 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"answer":"ok"}' }] } }] }),
          { status: 200 },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    const provider = createStructuredGeminiProvider({
      apiKey: "private-key",
      model: "gemini-3-flash-preview",
    });

    await expect(
      provider.generateStructuredOutput({
        prompt: "Return JSON",
        schema: {},
        parse: (value) => z.object({ answer: z.string() }).parse(value),
      }),
    ).resolves.toEqual({ answer: "ok" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain("gemini-3.5-flash-lite");
  });

  it("uses another stable model when the configured model is rate limited", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 429 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"answer":"ok"}' }] } }] }),
          { status: 200 },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    const provider = createStructuredGeminiProvider({
      apiKey: "private-key",
      model: "gemini-3.5-flash-lite",
    });

    await expect(
      provider.generateStructuredOutput({
        prompt: "Return JSON",
        schema: {},
        parse: (value) => z.object({ answer: z.string() }).parse(value),
      }),
    ).resolves.toEqual({ answer: "ok" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain("gemini-3.1-flash-lite");
  });

  it("uses another stable model when the configured model is temporarily unavailable", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 503 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"answer":"ok"}' }] } }] }),
          { status: 200 },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    const provider = createStructuredGeminiProvider({
      apiKey: "private-key",
      model: "gemini-3.5-flash-lite",
    });

    await expect(
      provider.generateStructuredOutput({
        prompt: "Return JSON",
        schema: {},
        parse: (value) => z.object({ answer: z.string() }).parse(value),
      }),
    ).resolves.toEqual({ answer: "ok" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain("gemini-3.1-flash-lite");
  });

  it("assembles streamed structured output and reports usage once", async () => {
    const chunks = [
      {
        candidates: [
          { content: { parts: [{ text: "thought", thought: true }, { text: '{"answer":' }] } },
        ],
      },
      {
        candidates: [{ content: { parts: [{ text: '"ready"}' }] } }],
        usageMetadata: { promptTokenCount: 6, candidatesTokenCount: 4, totalTokenCount: 10 },
      },
    ];
    const response = new Response(
      chunks.map((chunk) => "data: " + JSON.stringify(chunk) + "\n\n").join(""),
      {
        headers: { "Content-Type": "text/event-stream" },
      },
    );
    const fetchMock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal("fetch", fetchMock);
    const onUsage = vi.fn();
    const provider = createStructuredGeminiProvider({ apiKey: "private-key" });
    await expect(
      provider.generateStructuredOutput({
        prompt: "Return JSON",
        schema: { type: "OBJECT" },
        stream: true,
        onUsage,
        parse: (value) => z.object({ answer: z.string() }).parse(value),
      }),
    ).resolves.toEqual({ answer: "ready" });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(":streamGenerateContent?alt=sse"),
      expect.anything(),
    );
    expect(onUsage).toHaveBeenCalledExactlyOnceWith({
      inputTokens: 6,
      outputTokens: 4,
      totalTokens: 10,
    });
  });

  it("handles missing configuration without making a request", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const provider = createStructuredGeminiProvider({});
    await expect(
      provider.generateStructuredOutput({
        prompt: "Return JSON",
        schema: {},
        parse: (value) => value,
      }),
    ).rejects.toMatchObject({ code: "CONFIGURATION" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

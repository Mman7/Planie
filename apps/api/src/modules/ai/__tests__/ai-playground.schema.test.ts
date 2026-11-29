import { describe, expect, it } from "vitest";
import { aiPlaygroundSchema } from "../schemas/ai-playground.schema";

describe("aiPlaygroundSchema", () => {
  it("accepts a valid playground request", () => {
    expect(
      aiPlaygroundSchema.parse({
        prompt: "Explain a TypeScript interface.",
        systemInstruction: "Be concise.",
        temperature: 0.7,
        maxOutputTokens: 1024,
      }),
    ).toMatchObject({ prompt: "Explain a TypeScript interface." });
  });

  it.each([
    { prompt: "" },
    {},
    { prompt: "x".repeat(10_001) },
    { prompt: "x", temperature: 2.1 },
    { prompt: "x", maxOutputTokens: 0 },
  ])("rejects invalid input", (input) => {
    expect(() => aiPlaygroundSchema.parse(input)).toThrow();
  });
});

import type {
  GeminiGenerateContent,
  GeminiProvider,
  TextGenerationInput,
  TextGenerationResult,
} from "../../types/ai.types";

export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";
export const BACKUP_GEMINI_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3-flash-preview",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemma-4-26b-a4b-it",
  "gemma-4-31b-it",
] as const;
const REQUEST_TIMEOUT_MS = 20_000;
const MAX_TRANSIENT_RETRIES = 1;
const GEMINI_API_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const TIMEOUT_MESSAGE = "The AI provider request timed out";

export type GeminiProviderErrorCode =
  | "CONFIGURATION"
  | "AUTHENTICATION"
  | "MODEL_NOT_FOUND"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "UNAVAILABLE"
  | "EMPTY_RESPONSE"
  | "UNKNOWN";

export class GeminiProviderError extends Error {
  public constructor(
    public readonly code: GeminiProviderErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "GeminiProviderError";
  }
}

interface GeminiProviderOptions {
  apiKey?: string;
  model?: string;
  generateContent?: GeminiGenerateContent;
}

interface GeminiHttpError extends Error {
  status: number;
}

function createGeminiHttpError(status: number): GeminiHttpError {
  const error = new Error("The Gemini API request failed") as GeminiHttpError;
  error.name = "GeminiHttpError";
  error.status = status;
  return error;
}

function statusOf(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("status" in error)) return undefined;
  const status = error.status;
  return typeof status === "number" ? status : undefined;
}

function mapProviderError(error: unknown): GeminiProviderError {
  if (error instanceof GeminiProviderError) return error;
  if (error instanceof Error && error.name === "TimeoutError") {
    return new GeminiProviderError("TIMEOUT", TIMEOUT_MESSAGE);
  }

  const status = statusOf(error);
  if (status === 401 || status === 403) {
    return new GeminiProviderError("AUTHENTICATION", "The AI provider rejected the API key");
  }
  if (status === 404) {
    return new GeminiProviderError("MODEL_NOT_FOUND", "The configured AI model was not found");
  }
  if (status === 429) {
    return new GeminiProviderError("RATE_LIMITED", "The AI provider rate limit was exceeded");
  }
  if (status !== undefined && status >= 500) {
    return new GeminiProviderError("UNAVAILABLE", "The AI provider is unavailable");
  }
  return new GeminiProviderError("UNKNOWN", "The AI provider request failed");
}

function isTransient(error: unknown): boolean {
  const status = statusOf(error);
  return status === 500 || status === 502 || status === 503 || status === 504;
}

async function generateWithRetry(
  generateContent: GeminiGenerateContent,
  request: Parameters<GeminiGenerateContent>[0],
): Promise<Awaited<ReturnType<GeminiGenerateContent>>> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await generateContent(request);
    } catch (error: unknown) {
      if (!isTransient(error) || attempt >= MAX_TRANSIENT_RETRIES) throw error;
    }
  }
}

function shouldTryNextModel(error: unknown): boolean {
  if (!(error instanceof GeminiProviderError)) return false;
  return ["MODEL_NOT_FOUND", "RATE_LIMITED", "TIMEOUT", "UNAVAILABLE"].includes(error.code);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function textFromGeminiResponse(value: unknown): string | undefined {
  if (!isRecord(value) || !Array.isArray(value.candidates)) return undefined;
  const candidates: unknown[] = value.candidates;
  const firstCandidate: unknown = candidates[0];
  if (!isRecord(firstCandidate) || !isRecord(firstCandidate.content)) return undefined;
  const parts: unknown = firstCandidate.content.parts;
  if (!Array.isArray(parts)) return undefined;
  const responseParts: unknown[] = parts;
  const textPart = responseParts.find(
    (part: unknown) => isRecord(part) && typeof part.text === "string",
  );
  return isRecord(textPart) && typeof textPart.text === "string" ? textPart.text : undefined;
}

function requestBody(request: Parameters<GeminiGenerateContent>[0]) {
  const config = request.config;
  const body: Record<string, unknown> = {
    contents: [{ parts: [{ text: request.contents }] }],
    generationConfig: {},
  };
  if (config?.systemInstruction) {
    body.systemInstruction = { parts: [{ text: config.systemInstruction }] };
  }
  const generationConfig = body.generationConfig as Record<string, unknown>;
  if (config?.temperature !== undefined) generationConfig.temperature = config.temperature;
  if (config?.maxOutputTokens !== undefined) {
    generationConfig.maxOutputTokens = config.maxOutputTokens;
  }
  return body;
}

async function fetchGeminiContent(
  apiKey: string,
  request: Parameters<GeminiGenerateContent>[0],
): Promise<Awaited<ReturnType<GeminiGenerateContent>>> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(
      `${GEMINI_API_BASE_URL}/${encodeURIComponent(request.model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(requestBody(request)),
        signal: controller.signal,
      },
    );
    if (!response.ok) throw createGeminiHttpError(response.status);
    return { text: textFromGeminiResponse(JSON.parse(await response.text()) as unknown) };
  } catch (error: unknown) {
    console.error("[gemini] request failed", {
      model: request.model,
      name: error instanceof Error ? error.name : "unknown",
      status: statusOf(error),
    });
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new GeminiProviderError("TIMEOUT", TIMEOUT_MESSAGE);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

export function createGeminiProvider(options: GeminiProviderOptions): GeminiProvider {
  const configuredModel = options.model?.trim();
  const model =
    configuredModel && configuredModel.length > 0 ? configuredModel : DEFAULT_GEMINI_MODEL;
  const generateContent =
    options.generateContent ??
    (async (request: Parameters<GeminiGenerateContent>[0]) => {
      if (!options.apiKey) {
        throw new GeminiProviderError("CONFIGURATION", "Gemini API key is not configured");
      }
      return fetchGeminiContent(options.apiKey, request);
    });
  const models = [...new Set([model, ...BACKUP_GEMINI_MODELS])];

  return {
    async generateText(input: TextGenerationInput): Promise<TextGenerationResult> {
      if (!options.apiKey && !options.generateContent) {
        throw new GeminiProviderError("CONFIGURATION", "Gemini API key is not configured");
      }

      let lastError: unknown;
      for (const candidateModel of models) {
        try {
          const response = await generateWithRetry(generateContent, {
            model: candidateModel,
            contents: input.prompt,
            config: {
              systemInstruction: input.systemInstruction,
              temperature: input.temperature,
              maxOutputTokens: input.maxOutputTokens,
            },
          });
          const text = response.text?.trim();
          if (!text)
            throw new GeminiProviderError("EMPTY_RESPONSE", "The AI provider returned no text");
          return { text, model: candidateModel };
        } catch (error: unknown) {
          lastError = error;
          if (!shouldTryNextModel(mapProviderError(error))) throw mapProviderError(error);
        }
      }
      throw mapProviderError(lastError);
    },
  };
}

import { readEventStream } from "@repo/shared";
import {
  AIProviderError,
  AI_REQUEST_TIMEOUT_MS,
  type AIProviderAttempt,
  type AIProvider,
  type AIUsage,
  type StructuredGenerationInput,
  type GeminiGenerateContent,
  type GeminiProvider,
  type TextGenerationInput,
  type TextGenerationResult,
} from "../../types/ai.types";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const STRUCTURED_FALLBACK_MODELS = ["gemini-3.1-flash-lite"] as const;
export const BACKUP_GEMINI_MODELS = [DEFAULT_GEMINI_MODEL, ...STRUCTURED_FALLBACK_MODELS] as const;
const DEFAULT_TEXT_OUTPUT_TOKENS = 2048;
const MAX_TRANSIENT_RETRIES = 1;
const GEMINI_API_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const TIMEOUT_MESSAGE = "The AI provider request timed out";
// Manual mode works on older Workers compatibility dates. Non-2xx responses, including redirects, are rejected below.
const GEMINI_REDIRECT_MODE = "manual";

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
  debug?: boolean;
  generateContent?: GeminiGenerateContent;
  onAttempt?: (attempt: AIProviderAttempt) => void;
}

function logProviderRequest(debug: boolean | undefined, model: string, body: unknown) {
  if (!debug) return;
  console.warn(
    `[AI Debug] Gemini request (${model}):\n${JSON.stringify({ model, body }, null, 2)}`,
  );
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

async function measureAttempt<T>(
  model: string,
  observe: GeminiProviderOptions["onAttempt"],
  run: (report: (usage: AIUsage) => void) => Promise<T>,
) {
  const started = Date.now();
  let usage: AIUsage | undefined;
  let errorCategory: string | undefined;
  try {
    return await run((reported) => {
      usage = reported;
    });
  } catch (error) {
    errorCategory = mapStructuredRequestError(error).code;
    throw error;
  } finally {
    observe?.({
      model,
      timestamp: new Date(started).toISOString(),
      durationMs: Date.now() - started,
      status: errorCategory ? "error" : "success",
      errorCategory,
      usage,
    });
  }
}

function statusOf(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("status" in error)) return undefined;
  const status = error.status;
  return typeof status === "number" ? status : undefined;
}

function shouldRetryStructuredWithAnotherModel(error: unknown): boolean {
  const status = statusOf(error);
  return (
    status === 404 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  );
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
    (part: unknown) => isRecord(part) && typeof part.text === "string" && part.thought !== true,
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
  apiKey: string | undefined,
  request: Parameters<GeminiGenerateContent>[0],
  signal: AbortSignal,
  onUsage: (usage: AIUsage) => void,
): Promise<Awaited<ReturnType<GeminiGenerateContent>>> {
  if (!apiKey) {
    throw new GeminiProviderError("CONFIGURATION", "Gemini API key is not configured");
  }
  try {
    const response = await fetch(
      `${GEMINI_API_BASE_URL}/${encodeURIComponent(request.model)}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify(requestBody(request)),
        redirect: GEMINI_REDIRECT_MODE,
        signal,
      },
    );
    if (!response.ok) throw createGeminiHttpError(response.status);
    const payload: unknown = await response.json();
    reportUsage(payload, onUsage);
    const text = textFromGeminiResponse(payload);
    if (!text?.trim())
      throw new GeminiProviderError("EMPTY_RESPONSE", "The AI provider returned no text");
    return { text };
  } catch (error: unknown) {
    if (signal.aborted) {
      throw new GeminiProviderError("TIMEOUT", TIMEOUT_MESSAGE);
    }
    throw error;
  }
}

export function createGeminiProvider(options: GeminiProviderOptions): GeminiProvider {
  const configuredModel = options.model?.trim();
  const model =
    configuredModel && configuredModel.length > 0 ? configuredModel : DEFAULT_GEMINI_MODEL;
  const models = [...new Set([model, ...BACKUP_GEMINI_MODELS])];

  return {
    async generateText(input: TextGenerationInput): Promise<TextGenerationResult> {
      const { apiKey, generateContent: injectedGenerateContent } = options;
      const signal = AbortSignal.timeout(AI_REQUEST_TIMEOUT_MS);
      const generateContent: GeminiGenerateContent =
        injectedGenerateContent ??
        ((request) =>
          measureAttempt(request.model, options.onAttempt, (report) =>
            fetchGeminiContent(apiKey, request, signal, report),
          ));
      let lastError: unknown;
      for (const candidateModel of models) {
        if (signal.aborted) throw new GeminiProviderError("TIMEOUT", TIMEOUT_MESSAGE);
        try {
          const request = {
            model: candidateModel,
            contents: input.prompt,
            config: {
              systemInstruction: input.systemInstruction,
              temperature: input.temperature,
              maxOutputTokens: input.maxOutputTokens ?? DEFAULT_TEXT_OUTPUT_TOKENS,
            },
          };
          logProviderRequest(options.debug, candidateModel, requestBody(request));
          const response = await generateWithRetry(generateContent, request);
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

async function requestStructuredOutput<T>(
  options: GeminiProviderOptions,
  input: StructuredGenerationInput<T>,
): Promise<T> {
  const apiKey = options.apiKey;
  if (!apiKey) throw new AIProviderError("CONFIGURATION");
  const configuredModel = options.model?.trim();
  const model =
    configuredModel && configuredModel.length > 0 ? configuredModel : DEFAULT_GEMINI_MODEL;
  const models = [...new Set([model, DEFAULT_GEMINI_MODEL, ...STRUCTURED_FALLBACK_MODELS])];
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, input.timeoutMs ?? AI_REQUEST_TIMEOUT_MS);
  try {
    return await fetchStructuredOutputWithFallback(
      { apiKey, onAttempt: options.onAttempt, debug: options.debug },
      models,
      input,
      controller.signal,
    );
  } catch (error: unknown) {
    throw mapStructuredRequestError(error);
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchStructuredOutputWithFallback<T>(
  {
    apiKey,
    onAttempt,
    debug,
  }: {
    apiKey: string;
    onAttempt: GeminiProviderOptions["onAttempt"];
    debug?: boolean;
  },
  models: string[],
  input: StructuredGenerationInput<T>,
  signal: AbortSignal,
): Promise<T> {
  let lastError: unknown;
  for (const model of models) {
    try {
      const body = {
        contents: [{ parts: [{ text: input.prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: input.schema,
          temperature: 0.2,
          maxOutputTokens: input.maxOutputTokens,
        },
      };
      logProviderRequest(debug, model, body);
      return await measureAttempt(model, onAttempt, async (report) => {
        const response = await fetch(structuredUrl(model, input.stream), {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify(body),
          redirect: GEMINI_REDIRECT_MODE,
          signal,
        });
        if (!response.ok) throw createGeminiHttpError(response.status);
        const text = (
          await readStructuredText(response, (usage) => {
            report(usage);
            input.onUsage?.(usage);
          })
        )?.trim();
        if (!text) throw new AIProviderError("INVALID_OUTPUT");
        return parseStructuredOutput(input, text);
      });
    } catch (error: unknown) {
      lastError = error;
      if (!shouldRetryStructuredWithAnotherModel(error) || model === models.at(-1)) throw error;
    }
  }
  throw lastError;
}

function structuredUrl(model: string, stream?: boolean) {
  const method = stream ? "streamGenerateContent?alt=sse" : "generateContent";
  return GEMINI_API_BASE_URL + "/" + encodeURIComponent(model) + ":" + method;
}

async function readStructuredText(
  response: Response,
  onUsage: StructuredGenerationInput<unknown>["onUsage"],
) {
  if (!response.headers.get("content-type")?.includes("text/event-stream")) {
    const payload: unknown = await response.json();
    reportUsage(payload, onUsage);
    return textFromGeminiResponse(payload);
  }
  if (!response.body) {
    throw new AIProviderError("INVALID_OUTPUT");
  }
  let text = "";
  let usage: unknown;
  for await (const { data } of readEventStream(response.body)) {
    const payload = parseStructuredJson(data);
    if (isRecord(payload) && isRecord(payload.usageMetadata)) {
      usage = payload;
    }
    text += textFromGeminiResponse(payload) ?? "";
    if (text.length > 64_000) {
      throw new AIProviderError("INVALID_OUTPUT");
    }
  }
  reportUsage(usage, onUsage);
  return text;
}

function reportUsage(payload: unknown, onUsage: StructuredGenerationInput<unknown>["onUsage"]) {
  if (!onUsage || !isRecord(payload) || !isRecord(payload.usageMetadata)) {
    return;
  }
  const { promptTokenCount, candidatesTokenCount, totalTokenCount } = payload.usageMetadata;
  onUsage({
    inputTokens: typeof promptTokenCount === "number" ? promptTokenCount : undefined,
    outputTokens: typeof candidatesTokenCount === "number" ? candidatesTokenCount : undefined,
    totalTokens: typeof totalTokenCount === "number" ? totalTokenCount : undefined,
  });
}

function parseStructuredOutput<T>(input: StructuredGenerationInput<T>, text: string): T {
  const value = parseStructuredJson(text);
  try {
    return input.parse(value);
  } catch {
    throw new AIProviderError("INVALID_OUTPUT");
  }
}

function mapStructuredRequestError(error: unknown): AIProviderError {
  if (error instanceof AIProviderError) return error;
  if (error instanceof GeminiProviderError) return mapStructuredError(error);
  if (error instanceof DOMException && error.name === "AbortError")
    return new AIProviderError("TIMEOUT");
  return mapStructuredError(mapProviderError(error));
}

function parseStructuredJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new AIProviderError("INVALID_OUTPUT");
  }
}

function mapStructuredError(error: GeminiProviderError): AIProviderError {
  const codes = {
    CONFIGURATION: "CONFIGURATION",
    AUTHENTICATION: "AUTHENTICATION",
    MODEL_NOT_FOUND: "UNAVAILABLE",
    RATE_LIMITED: "RATE_LIMITED",
    TIMEOUT: "TIMEOUT",
    UNAVAILABLE: "UNAVAILABLE",
    EMPTY_RESPONSE: "INVALID_OUTPUT",
    UNKNOWN: "UNAVAILABLE",
  } as const;
  return new AIProviderError(codes[error.code]);
}

export function createStructuredGeminiProvider(options: GeminiProviderOptions): AIProvider {
  return {
    generateStructuredOutput<T>(input: StructuredGenerationInput<T>): Promise<T> {
      return requestStructuredOutput(options, input);
    },
  };
}

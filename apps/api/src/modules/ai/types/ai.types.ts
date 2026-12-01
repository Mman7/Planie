export const AI_REQUEST_TIMEOUT_MS = 20 * 60 * 1_000;

export interface TextGenerationInput {
  prompt: string;
  systemInstruction?: string;
  temperature?: number;
  maxOutputTokens?: number;
}

export interface TextGenerationResult {
  text: string;
  model: string;
}

export interface GeminiGenerateContentRequest {
  model: string;
  contents: string;
  config?: {
    systemInstruction?: string;
    temperature?: number;
    maxOutputTokens?: number;
  };
}

export interface GeminiGenerateContentResponse {
  text?: string;
}

export type GeminiGenerateContent = (
  request: GeminiGenerateContentRequest,
) => Promise<GeminiGenerateContentResponse>;

export interface GeminiProvider {
  generateText(input: TextGenerationInput): Promise<TextGenerationResult>;
}

export interface AIUsage {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}

export interface AIProviderAttempt {
  model: string;
  timestamp: string;
  durationMs: number;
  status: "success" | "error";
  errorCategory?: string;
  usage?: AIUsage;
}

export interface StructuredGenerationInput<T> {
  prompt: string;
  schema: Record<string, unknown>;
  parse: (value: unknown) => T;
  timeoutMs?: number;
  stream?: boolean;
  maxOutputTokens?: number;
  onUsage?: (usage: AIUsage) => void;
}

export interface AIProvider {
  generateStructuredOutput<T>(input: StructuredGenerationInput<T>): Promise<T>;
}

export type AIProviderErrorCode =
  | "CONFIGURATION"
  | "AUTHENTICATION"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "INVALID_OUTPUT"
  | "UNAVAILABLE";

export class AIProviderError extends Error {
  public constructor(public readonly code: AIProviderErrorCode) {
    super("AI provider request failed");
    this.name = "AIProviderError";
  }
}

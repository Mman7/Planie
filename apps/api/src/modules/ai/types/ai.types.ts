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

export interface AIProvider {
  generateStructuredOutput<T>(input: {
    prompt: string;
    schema: Record<string, unknown>;
    parse: (value: unknown) => T;
  }): Promise<T>;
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

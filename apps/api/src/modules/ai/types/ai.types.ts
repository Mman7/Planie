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

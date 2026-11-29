import { z } from "zod";

export const aiPlaygroundSchema = z
  .object({
    prompt: z.string().trim().min(1).max(10_000),
    systemInstruction: z.string().trim().max(4_000).optional(),
    temperature: z.number().min(0).max(2).optional(),
    maxOutputTokens: z.number().int().min(1).max(8_192).optional(),
  })
  .strict();

export type AiPlaygroundInput = z.infer<typeof aiPlaygroundSchema>;

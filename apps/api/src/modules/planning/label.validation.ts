import { z } from "zod";

export const labelSchema = z.strictObject({
  name: z.string().trim().min(1).max(60),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
});

export type LabelInput = z.infer<typeof labelSchema>;

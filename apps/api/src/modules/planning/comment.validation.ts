import { z } from "zod";

export const commentSchema = z.strictObject({
  content: z.string().trim().min(1).max(5000),
});

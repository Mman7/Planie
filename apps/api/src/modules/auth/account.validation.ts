import { z } from "zod";

export const deleteAccountSchema = z.strictObject({
  confirmation: z.literal("DELETE"),
  password: z.string().min(1).max(128),
});

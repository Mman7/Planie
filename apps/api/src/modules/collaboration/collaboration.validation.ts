import { z } from "zod";

export const roleSchema = z.strictObject({ role: z.enum(["EDITOR", "VIEWER"]) });

import { z } from "zod";

export const timeEntrySchema = z.strictObject({
  date: z.iso.date(),
  minutes: z.number().int().min(1).max(1440),
});

export type TimeEntryInput = z.infer<typeof timeEntrySchema>;

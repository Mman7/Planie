import { z } from "zod";

const timezone = z
  .string()
  .max(100)
  .refine((value) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  });

export const reminderSchema = z.strictObject({
  timezone,
  since: z.iso.datetime().optional(),
  dueDateRemindersEnabled: z.boolean(),
  reminderDaysBefore: z.array(z.number().int().min(0).max(30)).max(31),
  weeklySummaryEnabled: z.boolean(),
  weeklySummaryDay: z.number().int().min(0).max(6),
  weeklySummaryTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
});
export type ReminderPreferences = z.infer<typeof reminderSchema>;

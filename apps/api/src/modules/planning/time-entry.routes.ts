import { Hono } from "hono";
import type { AppEnv } from "../../config/env";
import { createTimeEntry, deleteTimeEntry, listTimeEntries } from "./time-entry.controller";

const TIME_ENTRIES = "/:projectId/tasks/:taskId/time-entries";
export const timeEntryRoutes = new Hono<AppEnv>();
timeEntryRoutes.get(TIME_ENTRIES, listTimeEntries);
timeEntryRoutes.post(TIME_ENTRIES, createTimeEntry);
timeEntryRoutes.delete(`${TIME_ENTRIES}/:entryId`, deleteTimeEntry);

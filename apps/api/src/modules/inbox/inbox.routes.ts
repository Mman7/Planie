import { Hono } from "hono";
import type { AppEnv } from "../../config/env";
import { listActivity, listInbox, markRead, refreshInbox } from "./inbox.controller";

export const inboxRoutes = new Hono<AppEnv>();
inboxRoutes.get("/", listInbox);
inboxRoutes.get("/activity", listActivity);
inboxRoutes.patch("/:id/read", markRead);
inboxRoutes.post("/refresh", refreshInbox);

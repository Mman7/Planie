import { Hono } from "hono";
import type { AppEnv } from "../../../config/env";
import { generatePlaygroundText } from "../controllers/ai-playground.controller";

export const aiPlaygroundRoutes = new Hono<AppEnv>();

aiPlaygroundRoutes.post("/playground", generatePlaygroundText);

import { Hono } from "hono";
import type { AppEnv } from "../../config/env";
import { deleteTemplate, listTemplates, saveTemplate, useTemplate } from "./template.controller";

export const templateRoutes = new Hono<AppEnv>();
templateRoutes.get("/", listTemplates);
templateRoutes.post("/", saveTemplate);
templateRoutes.post("/:id/projects", useTemplate);
templateRoutes.delete("/:id", deleteTemplate);

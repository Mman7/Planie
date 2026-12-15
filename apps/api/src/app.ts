import { cors } from "hono/cors";
import { Hono } from "hono";
import { assistantRoutes } from "./modules/assistant/assistant.routes";
import { assertPublicApiConfiguration, type AppEnv, type Bindings } from "./config/env";
import { errorMiddleware } from "./middleware/error.middleware";
import {
  configuredOrigin,
  limitRequestBody,
  requireWriteOrigin,
} from "./middleware/request-policy";
import { successResponse } from "./lib/response";
import { getCurrentUser } from "./modules/auth/auth.controller";
import { createRequestAuth } from "./modules/auth/auth";
import { projectRoutes } from "./modules/projects/project.routes";
import { planningRoutes } from "./modules/planning/planning.routes";
import { milestoneRoutes } from "./modules/planning/milestone.routes";
import { commentRoutes } from "./modules/planning/comment.routes";
import { labelRoutes } from "./modules/planning/label.routes";
import { timeEntryRoutes } from "./modules/planning/time-entry.routes";
import { templateRoutes } from "./modules/templates/template.routes";
import {
  collaborationRoutes,
  invitationRoutes,
} from "./modules/collaboration/collaboration.routes";
import { accountRoutes } from "./modules/auth/account.routes";
import { inboxRoutes } from "./modules/inbox/inbox.routes";
import { aiPlaygroundRoutes } from "./modules/ai/routes/ai-playground.routes";

const PROJECT_API = "/api/projects";

export function createApp() {
  const app = new Hono<AppEnv>();

  app.use("*", async (c, next) => {
    c.set("requestId", crypto.randomUUID());
    await next();
  });
  app.use("/api/*", async (c, next) => {
    assertPublicApiConfiguration(c.env, c.req.url);
    await next();
  });
  app.use(
    "/api/*",
    cors({
      origin: (origin, c) => (origin === configuredOrigin(c.env as Bindings) ? origin : undefined),
      credentials: true,
      exposeHeaders: ["Retry-After"],
    }),
  );
  app.use("/api/*", async (c, next) => {
    c.header("X-Content-Type-Options", "nosniff");
    await next();
  });
  app.use("/api/*", requireWriteOrigin, limitRequestBody(96 * 1024));

  app.get("/api/health", async (c) => {
    await c.env.DB.prepare("SELECT 1 AS connected").first();
    return c.json(successResponse({ status: "healthy", database: "connected" }));
  });

  // put the auth routes before the project and planning routes
  app.get("/api/auth/me", getCurrentUser);
  app.on(["GET", "POST"], "/api/auth/*", (c) => {
    return createRequestAuth(c.env).handler(c.req.raw);
  });
  app.route(PROJECT_API, projectRoutes);
  app.route(PROJECT_API, planningRoutes);
  app.route(PROJECT_API, milestoneRoutes);
  app.route(PROJECT_API, commentRoutes);
  app.route(PROJECT_API, labelRoutes);
  app.route(PROJECT_API, timeEntryRoutes);
  app.route("/api/templates", templateRoutes);
  app.route(PROJECT_API, collaborationRoutes);
  app.route("/api/invitations", invitationRoutes);
  app.route("/api/account", accountRoutes);
  app.route("/api/inbox", inboxRoutes);
  app.route("/api/ai", aiPlaygroundRoutes);
  app.route("/api/assistant", assistantRoutes);

  app.notFound((c) =>
    c.json(
      {
        success: false,
        error: { code: "NOT_FOUND", message: "Route not found" },
      },
      404,
    ),
  );

  app.onError(errorMiddleware);

  return app;
}

import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  dbCredentials: {
    // db:studio supplies the Wrangler D1 file; keep local.db as the fallback
    // for standalone Drizzle commands and schema generation.
    url: process.env.DRIZZLE_STUDIO_DB ?? "./drizzle/local.db",
  },
  schema: "./src/schema/index.ts",
  out: "./drizzle/migrations",
  strict: true,
  verbose: true,
});

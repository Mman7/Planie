import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { getPlatformProxy } from "wrangler";
import type { Bindings } from "../config/env";

const MIGRATIONS = resolve("../../packages/database/drizzle/migrations");

export async function migrateTestDatabase() {
  const proxy = await getPlatformProxy<Pick<Bindings, "DB">>({
    configPath: "wrangler.jsonc",
    persist: false,
  });
  try {
    const names = (await readdir(MIGRATIONS)).filter((name) => name.endsWith(".sql")).sort();
    for (const name of names) {
      const contents = await readFile(resolve(MIGRATIONS, name), "utf8");
      const statements = contents
        .split("--> statement-breakpoint")
        .map((statement) => statement.trim())
        .filter(Boolean);
      await proxy.env.DB.batch(statements.map((statement) => proxy.env.DB.prepare(statement)));
    }
    return proxy;
  } catch (error) {
    await proxy.dispose();
    throw error;
  }
}

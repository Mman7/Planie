import { error as logError } from "node:console";
import { readdir, stat } from "node:fs/promises";
import process from "node:process";
import { fileURLToPath, URL } from "node:url";
import { join, resolve } from "node:path";
import { spawn } from "node:child_process";

const apiDirectory = fileURLToPath(new URL("..", import.meta.url));
const d1Directory = resolve(apiDirectory, ".wrangler/state/v3/d1/miniflare-D1DatabaseObject");

const databaseFiles = (await readdir(d1Directory))
  .filter((file) => file.endsWith(".sqlite") && file !== "metadata.sqlite")
  .map(async (file) => ({
    path: join(d1Directory, file),
    modifiedAt: (await stat(join(d1Directory, file))).mtimeMs,
  }));

const databases = await Promise.all(databaseFiles);
const database = databases.sort((left, right) => right.modifiedAt - left.modifiedAt)[0];

if (!database) {
  logError("No local Wrangler D1 database found. Run `pnpm db:migrate:local` first.");
  process.exit(1);
}

const command = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
const studio = spawn(
  command,
  [
    "--dir",
    "../../packages/database",
    "exec",
    "drizzle-kit",
    "studio",
    "--config",
    "drizzle.config.ts",
  ],
  {
    cwd: apiDirectory,
    env: { ...process.env, DRIZZLE_STUDIO_DB: database.path },
    shell: process.platform === "win32",
    stdio: "inherit",
  },
);

studio.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 1);
});

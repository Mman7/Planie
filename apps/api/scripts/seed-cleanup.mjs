import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";

function execute(command, json = false) {
  const tempDir = mkdtempSync(join(tmpdir(), "planner-cleanup-"));
  const sqlFile = join(tempDir, "cleanup.sql");
  writeFileSync(sqlFile, command, "utf8");
  const result = spawnSync(
    "pnpm",
    [
      "exec",
      "wrangler",
      "d1",
      "execute",
      "ai-project-planner-db",
      "--local",
      "--config",
      "wrangler.jsonc",
      ...(json ? ["--json"] : []),
      "--file",
      sqlFile,
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      stdio: json ? ["ignore", "pipe", "inherit"] : "inherit",
      shell: process.platform === "win32",
    },
  );

  rmSync(tempDir, { recursive: true, force: true });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    if (result.stderr) process.stderr.write(result.stderr);
    process.exit(result.status ?? 1);
  }
  return json ? result.stdout : undefined;
}

// Keep SQLite internals and Wrangler's migration ledger; clear all application
// tables discovered from the local database so new tables are included too.
const output = execute(
  "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT IN ('d1_migrations', '__drizzle_migrations') ORDER BY name;",
  true,
);
const parsed = JSON.parse(output);
const tables = [];
function collectTableNames(value) {
  if (Array.isArray(value)) {
    for (const item of value) collectTableNames(item);
  } else if (value && typeof value === "object") {
    if (typeof value.name === "string") tables.push(value.name);
    for (const item of Object.values(value)) collectTableNames(item);
  }
}
collectTableNames(parsed);
const uniqueTables = [...new Set(tables)];

if (uniqueTables.length === 0) {
  throw new Error("No application tables found in the local D1 database.");
}

const clearCommand = uniqueTables
  .map((table) => {
    console.log(`Clearing ${table}...`);
    return `DELETE FROM \"${table.replaceAll('"', '""')}\"`;
  })
  .join(";\n");
execute(`${clearCommand};`);

console.log("Local database data cleared. Tables and migration history were preserved.");

import process from "node:process";
import { URL } from "node:url";

const apiUrl = process.env.API_URL ?? "http://localhost:8787";
const seedTarget = new URL(apiUrl);
if (
  !["http:", "https:"].includes(seedTarget.protocol) ||
  !["localhost", "127.0.0.1", "[::1]"].includes(seedTarget.hostname)
) {
  throw new Error("The demo seed cleanup requires a loopback API_URL.");
}

const origin = process.env.CORS_ORIGIN ?? "http://localhost:3000";
const credentials = {
  email: process.env.SEED_EMAIL ?? "demo@ai-project-planner.local",
  password: process.env.SEED_PASSWORD ?? "DemoPlanner123!",
};
const seededProjects = new Map([
  ["Mobile App Launch", "Launch a booking app for local fitness classes."],
  ["Website Redesign", "Create a clearer marketing site for a growing studio."],
  [
    "Task Split Replacement Demo",
    "A focused sample project for trying project-wide AI task breakdown and replacement dependency mapping.",
  ],
]);

let cookie = "";

function updateCookie(response) {
  const cookies = response.headers.getSetCookie?.() ?? [];
  if (cookies.length > 0) cookie = cookies.map((value) => value.split(";", 1)[0]).join("; ");
}

async function request(path, options = {}) {
  const headers = new globalThis.Headers(options.headers);
  if (!headers.has("origin")) headers.set("origin", origin);
  if (options.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  if (cookie) headers.set("cookie", cookie);

  const response = await globalThis.fetch(`${apiUrl}${path}`, {
    ...options,
    headers,
    redirect: "error",
  });
  updateCookie(response);
  return readResponse(response, path, options);
}

async function readResponse(response, path, options) {
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const message = body?.error?.message ?? body?.message ?? response.statusText;
    throw new Error(`${options.method ?? "GET"} ${path} failed (${response.status}): ${message}`);
  }
  return body;
}

async function authenticate() {
  const signIn = await request("/api/auth/sign-in/email", {
    method: "POST",
    body: JSON.stringify(credentials),
  });
  if (!signIn) throw new Error("Unable to authenticate the configured seed account.");
}

try {
  await authenticate();
  const projects = (await request("/api/projects?limit=100")).data.items;
  const matches = projects.filter(
    (project) => seededProjects.get(project.name) === project.description,
  );
  for (const project of matches) {
    await request(`/api/projects/${project.id}`, { method: "DELETE" });
  }
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.stderr.write(`Make sure the API is running at ${apiUrl} and the seed account exists.\n`);
  process.exitCode = 1;
}

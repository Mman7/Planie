import { assistantMessages, createDatabase, user } from "@repo/database";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../app";
import type { Bindings } from "../config/env";
import { claimInference } from "../modules/ai/ai-inference-limit";
import { migrateTestDatabase } from "./d1-fixture";

const APP_ORIGIN = "http://localhost:3000";
const API_ORIGIN = "http://localhost:8787";
const OWNER_EMAIL = "audit-owner@example.test";
const MEMBER_EMAIL = "audit-member@example.test";
const app = createApp();
let env: Bindings;
let close: (() => Promise<void>) | undefined;
let ownerCookie: string;
let memberCookie: string;

function request(path: string, init?: RequestInit) {
  return app.request(`${API_ORIGIN}${path}`, init, env);
}

async function asUser(cookie: string, method: string, path: string, body?: object) {
  return request(path, {
    method,
    headers: { Cookie: cookie, Origin: APP_ORIGIN, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function createFixture(cookie: string, path: string, body: object) {
  const response = await asUser(cookie, "POST", path, body);
  expect(response.status).toBe(201);
  const { data } = await response.json<{ data: { id: string } }>();
  return data.id;
}

async function register(email: string) {
  const response = await request("/api/auth/sign-up/email", {
    method: "POST",
    headers: { Origin: APP_ORIGIN, "Content-Type": "application/json" },
    body: JSON.stringify({ name: email, email, password: "fixture-only-Password123!" }),
  });
  expect(response.status).toBe(200);
  return response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
}

beforeAll(async () => {
  const fixture = await migrateTestDatabase();
  close = () => fixture.dispose();
  env = {
    DB: fixture.env.DB,
    BETTER_AUTH_SECRET: "fixture-only-secret-for-local-auth-session-tests-abcd1234",
    BETTER_AUTH_URL: API_ORIGIN,
    CORS_ORIGIN: APP_ORIGIN,
    GEMINI_API_KEY: "",
  };
  ownerCookie = await register(OWNER_EMAIL);
  memberCookie = await register(MEMBER_EMAIL);
}, 30000);

afterAll(async () => {
  await close?.();
});

describe("HTTP request boundaries", () => {
  it("fails closed when a public deployment inherits local origins", async () => {
    const url = "https://api.example.test/api/health";
    const misconfigured = await app.request(url, {}, env);
    expect(misconfigured.status).toBe(503);
    await expect(misconfigured.json()).resolves.toMatchObject({
      error: { code: "API_ORIGIN_NOT_CONFIGURED" },
    });
    const configured = await app.request(
      url,
      {},
      {
        ...env,
        BETTER_AUTH_URL: "https://api.example.test",
        CORS_ORIGIN: "https://planner.example.test",
      },
    );
    expect(configured.status).toBe(200);
  });

  it("applies the configured browser origin and preserves non-browser requests", async () => {
    const approved = await request("/api/projects", {
      method: "POST",
      headers: { Origin: APP_ORIGIN, Cookie: ownerCookie, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Local security fixture" }),
    });
    expect(approved.status).toBe(201);
    expect(approved.headers.get("Access-Control-Allow-Origin")).toBe(APP_ORIGIN);
    expect(approved.headers.get("X-Content-Type-Options")).toBe("nosniff");
    const project = await approved.json<{ data: { id: string } }>();
    const scoped = `/api/projects/${project.data.id}/plan`;
    expect((await request(scoped, { headers: { Cookie: ownerCookie } })).status).toBe(200);
    expect((await request(scoped, { headers: { Cookie: memberCookie } })).status).toBe(404);
    expect((await request(scoped)).status).toBe(401);

    const denied = await request("/api/projects", {
      method: "POST",
      headers: {
        Origin: "http://localhost:3016",
        Cookie: ownerCookie,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name: "Blocked origin fixture" }),
    });
    expect(denied.status).toBe(403);
    expect(denied.headers.get("Access-Control-Allow-Origin")).toBeNull();
    await expect(denied.json()).resolves.toMatchObject({ error: { code: "ORIGIN_NOT_ALLOWED" } });
  });

  it("returns consistent envelopes for malformed and oversized JSON", async () => {
    const headers = { Cookie: ownerCookie, "Content-Type": "application/json" };
    const malformed = await request("/api/projects", { method: "POST", headers, body: "{" });
    expect(malformed.status).toBe(400);
    await expect(malformed.json()).resolves.toMatchObject({ error: { code: "INVALID_JSON" } });
    const oversized = await request("/api/projects", {
      method: "POST",
      headers,
      body: " ".repeat(97 * 1024),
    });
    expect(oversized.status).toBe(413);
    await expect(oversized.json()).resolves.toMatchObject({ error: { code: "REQUEST_TOO_LARGE" } });
  });

  it("accepts the Planie Expo session lifecycle while rejecting disallowed origins", async () => {
    const expoHeaders = { "expo-origin": "planie://", "Content-Type": "application/json" };
    const email = "audit-mobile@example.test";
    const password = "fixture-only-Password123!";
    const registration = await request("/api/auth/sign-up/email", {
      method: "POST",
      headers: expoHeaders,
      body: JSON.stringify({ name: "Mobile fixture", email, password }),
    });
    expect(registration.status, await registration.text()).toBe(200);

    const login = await request("/api/auth/sign-in/email", {
      method: "POST",
      headers: expoHeaders,
      body: JSON.stringify({ email, password }),
    });
    expect(login.status, await login.text()).toBe(200);
    const cookie = login.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
    expect(cookie).not.toBe("");
    const authenticated = { ...expoHeaders, Cookie: cookie };
    const current = await request("/api/auth/get-session", { headers: authenticated });
    await expect(current.json()).resolves.toMatchObject({ user: { email } });

    const signOutPath = "/api/auth/sign-out";
    for (const headers of [
      { ...authenticated, "expo-origin": "other-app://" },
      { ...authenticated, Origin: "http://untrusted.test" },
      { ...authenticated, "Sec-Fetch-Site": "cross-site" },
    ]) {
      expect((await request(signOutPath, { method: "POST", headers })).status).toBe(403);
    }

    const logout = await request(signOutPath, { method: "POST", headers: authenticated });
    expect(logout.status, await logout.text()).toBe(200);
    expect((await request("/api/auth/me", { headers: { Cookie: cookie } })).status).toBe(401);
  });

  it("invalidates the authenticated session on sign-out", async () => {
    const cookie = await register("audit-signout@example.test");
    const headers = { Cookie: cookie, Origin: APP_ORIGIN };
    expect((await request("/api/inbox", { headers })).status).toBe(200);
    expect((await request("/api/auth/sign-out", { method: "POST", headers })).status).toBe(200);
    expect((await request("/api/inbox", { headers })).status).toBe(401);
  });
});

it("isolates projects, nested tasks and Assistant proposals across two real sessions", async () => {
  const projectA = await createFixture(ownerCookie, "/api/projects", { name: "Isolation A" });
  const projectB = await createFixture(memberCookie, "/api/projects", { name: "Isolation B" });
  const rootA = `/api/projects/${projectA}`;
  const rootB = `/api/projects/${projectB}`;
  const taskA = await createFixture(ownerCookie, `${rootA}/tasks`, { title: "Task A" });
  const taskB = await createFixture(memberCookie, `${rootB}/tasks`, { title: "Task B" });
  const phaseB = await createFixture(memberCookie, `${rootB}/phases`, { name: "Phase B" });
  const conversations = "/api/assistant/conversations";
  const chatA = await createFixture(ownerCookie, conversations, { projectId: projectA });
  const chatB = await createFixture(memberCookie, conversations, { projectId: projectB });
  const proposalId = crypto.randomUUID();
  await createDatabase(env.DB)
    .insert(assistantMessages)
    .values({
      id: proposalId,
      requestId: crypto.randomUUID(),
      conversationId: chatB,
      role: "ASSISTANT",
      messageType: "ACTION_PROPOSAL",
      content: "Fixture proposal",
      metadata: {
        projectId: projectB,
        revision: 0,
        expiresAt: Date.now() + 60_000,
        input: { operations: [{ kind: "delete_task", id: taskB }] },
      },
      createdAt: new Date(),
    });

  const denied = [
    asUser(ownerCookie, "GET", rootB),
    asUser(ownerCookie, "PATCH", rootB, { name: "Foreign update" }),
    asUser(ownerCookie, "DELETE", rootB),
    asUser(ownerCookie, "GET", `${rootB}/tasks/${taskB}`),
    asUser(ownerCookie, "PATCH", `${rootB}/tasks/${taskB}`, { title: "Foreign update" }),
    asUser(ownerCookie, "DELETE", `${rootB}/tasks/${taskB}`),
    asUser(ownerCookie, "GET", `${rootA}/tasks/${taskB}`),
    asUser(ownerCookie, "PATCH", `${rootA}/tasks/${taskB}`, { phaseId: null }),
    asUser(ownerCookie, "PATCH", `${rootA}/tasks/${taskA}`, { phaseId: phaseB }),
    asUser(ownerCookie, "POST", `${rootA}/tasks/${taskA}/dependencies`, {
      dependsOnTaskId: taskB,
    }),
    asUser(ownerCookie, "GET", `${conversations}/${chatB}`),
    asUser(ownerCookie, "GET", `${conversations}/${chatB}/messages`),
    asUser(ownerCookie, "POST", `${conversations}/${chatB}/messages`, {
      requestId: crypto.randomUUID(),
      content: "Show the project",
    }),
    asUser(ownerCookie, "POST", conversations, { projectId: projectB }),
    asUser(ownerCookie, "PATCH", `${conversations}/${chatA}`, { projectId: projectB }),
    ...[chatA, chatB].map((id) =>
      asUser(ownerCookie, "POST", `${conversations}/${id}/proposals/${proposalId}/decision`, {
        decision: "confirm",
      }),
    ),
  ];
  const responses = await Promise.all(denied);
  expect(responses.map(({ status }) => status)).toEqual([
    404, 404, 404, 404, 404, 404, 404, 404, 409, 409, 404, 404, 404, 404, 404, 404, 404,
  ]);
  await expect(responses[8]?.json()).resolves.toMatchObject({ error: { code: "INVALID_PHASE" } });
  const currentB = await asUser(memberCookie, "GET", `${rootB}/tasks/${taskB}`);
  expect(currentB.status).toBe(200);
  await expect(currentB.json()).resolves.toMatchObject({ data: { title: "Task B" } });
  const dependencies = await asUser(ownerCookie, "GET", `${rootA}/dependencies`);
  await expect(dependencies.json()).resolves.toMatchObject({ data: [] });
});

it("retains a task notification without a stale task link after deletion", async () => {
  const [owner] = await createDatabase(env.DB)
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, OWNER_EMAIL));
  if (!owner) throw new Error("Missing audit owner");
  const project = await createFixture(ownerCookie, "/api/projects", { name: "Inbox deletion" });
  const path = `/api/projects/${project}/tasks`;
  const task = await createFixture(ownerCookie, path, { title: "Delete me", assigneeId: owner.id });
  const response = await asUser(ownerCookie, "GET", "/api/inbox");
  const { data: items } = await response.json<{ data: { id: string; taskId: string }[] }>();
  const item = items.find(({ taskId }) => taskId === task);
  if (!item) throw new Error("Missing task notification");
  const read = await asUser(ownerCookie, "PATCH", `/api/inbox/${item.id}/read`);
  expect(read.status).toBe(200);

  expect((await asUser(ownerCookie, "DELETE", `${path}/${task}`)).status).toBe(204);
  const inbox = await asUser(ownerCookie, "GET", "/api/inbox");
  const { data: updated } = await inbox.json<{
    data: { id: string; projectId: string; taskId: string | null; readAt: string | null }[];
  }>();
  const notification = updated.find(({ id }) => id === item.id);
  expect(notification).toMatchObject({ projectId: project, taskId: null });
  expect(typeof notification?.readAt).toBe("string");
});

it("detaches only the deleted project's conversations and cascades its planning data", async () => {
  const project = await createFixture(ownerCookie, "/api/projects", { name: "Delete project" });
  const unrelated = await createFixture(ownerCookie, "/api/projects", { name: "Keep project" });
  const root = `/api/projects/${project}`;
  const collection = "/api/assistant/conversations";
  const linked = await createFixture(ownerCookie, collection, { projectId: project });
  const keep = await createFixture(ownerCookie, collection, { projectId: unrelated });
  const phaseId = await createFixture(ownerCookie, `${root}/phases`, { name: "Delete phase" });
  const first = await createFixture(ownerCookie, `${root}/tasks`, { title: "First", phaseId });
  const second = await createFixture(ownerCookie, `${root}/tasks`, { title: "Second", phaseId });
  expect(
    (
      await asUser(ownerCookie, "POST", `${root}/tasks/${second}/dependencies`, {
        dependsOnTaskId: first,
      })
    ).status,
  ).toBe(201);
  await createDatabase(env.DB)
    .insert(assistantMessages)
    .values({
      id: crypto.randomUUID(),
      requestId: crypto.randomUUID(),
      conversationId: linked,
      role: "USER",
      messageType: "TEXT",
      content: "Retain privately scoped history",
      metadata: { projectId: project },
      createdAt: new Date(),
    });

  expect((await asUser(ownerCookie, "DELETE", root)).status).toBe(204);
  expect((await asUser(ownerCookie, "GET", `/api/projects/${unrelated}`)).status).toBe(200);
  const detached = await asUser(ownerCookie, "GET", `${collection}/${linked}`);
  await expect(detached.json()).resolves.toMatchObject({
    data: { projectId: null, title: "Restricted conversation" },
  });
  const retained = await asUser(ownerCookie, "GET", `${collection}/${linked}/messages`);
  const { data: messages } = await retained.json<{ data: { content: string }[] }>();
  expect(messages).toEqual([]);
  const stored = await createDatabase(env.DB)
    .select({ content: assistantMessages.content })
    .from(assistantMessages)
    .where(eq(assistantMessages.conversationId, linked));
  expect(stored).toEqual([{ content: "Retain privately scoped history" }]);
  const unrelatedChat = await asUser(ownerCookie, "GET", `${collection}/${keep}`);
  await expect(unrelatedChat.json()).resolves.toMatchObject({ data: { projectId: unrelated } });
  for (const [query, ids] of [
    ["SELECT id FROM phases WHERE id = ?", [phaseId]],
    ["SELECT id FROM tasks WHERE id IN (?, ?)", [first, second]],
    [
      "SELECT id FROM task_dependencies WHERE task_id = ? OR depends_on_task_id = ?",
      [second, first],
    ],
  ] as const) {
    const result = await env.DB.prepare(query)
      .bind(...ids)
      .all();
    expect(result.results).toEqual([]);
  }
});

it("rejects an oversized transformation before reaching the provider", async () => {
  const cookie = await register("audit-large-snapshot@example.test");
  const project = await createFixture(cookie, "/api/projects", { name: "Large snapshot" });
  const root = `/api/projects/${project}`;
  for (let index = 0; index < 7; index += 1) {
    await createFixture(cookie, `${root}/tasks`, {
      title: `Task ${String(index)}`,
      description: "a".repeat(10_000),
    });
  }
  const response = await asUser(cookie, "POST", `${root}/ai/transform`, {
    instruction: "Summarize the project plan",
  });
  expect(response.status).toBe(413);
  await expect(response.json()).resolves.toMatchObject({ error: { code: "AI_PROJECT_TOO_LARGE" } });
});

it("enforces a shared fixed inference budget atomically and isolates accounts", async () => {
  const database = createDatabase(env.DB);
  const [owner] = await database
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, OWNER_EMAIL));
  const [member] = await database
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, MEMBER_EMAIL));
  if (!owner || !member) throw new Error("Missing audit fixture");

  const now = 60_000 + 12_345;
  const results = await Promise.all(
    Array.from({ length: 22 }, () => claimInference(database, owner.id, now)),
  );
  expect(results.filter((value) => value === 0)).toHaveLength(20);
  expect(results.filter((value) => value === 48)).toHaveLength(2);
  await expect(claimInference(database, member.id, now)).resolves.toBe(0);
  await expect(claimInference(database, owner.id, 120_000)).resolves.toBe(0);
  for (const minute of [2, 3, 4, 5, 6]) {
    const claims = await Promise.all(
      Array.from({ length: minute === 2 ? 19 : 20 }, () =>
        claimInference(database, owner.id, minute * 60_000),
      ),
    );
    expect(claims).toEqual(claims.map(() => 0));
  }
  await expect(claimInference(database, owner.id, 7 * 60_000)).resolves.toBe(85_980);
  await expect(claimInference(database, owner.id, 86_400_000)).resolves.toBe(0);

  const current = Date.now();
  const clock = vi.spyOn(Date, "now").mockReturnValue(current);
  try {
    await Promise.all(
      Array.from({ length: 20 }, () => claimInference(database, owner.id, current)),
    );
    const response = await request("/api/ai/playground", {
      method: "POST",
      headers: { Cookie: ownerCookie, "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "Summarize a local fixture" }),
    });
    expect(response.status).toBe(429);
    expect(Number(response.headers.get("Retry-After"))).toBeGreaterThan(0);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "AI_REQUEST_LIMIT" } });
  } finally {
    clock.mockRestore();
  }
});

import { expect, test, type Page, type Route } from "@playwright/test";
import { setTimeout as delay } from "node:timers/promises";
import type { ChatMessage, Conversation } from "../src/components/planner/assistant/assistant-api";

const PATH = "/api/assistant/conversations";
const PROJECT = {
  id: "project-1",
  name: "Release planning",
  description: null,
  status: "ACTIVE",
  priority: "MEDIUM",
  color: null,
  startDate: null,
  dueDate: null,
  updatedAt: "2026-11-30T00:00:00Z",
};
const PROPOSAL: ChatMessage = {
  id: "proposal-1",
  requestId: "test-request",
  role: "ASSISTANT",
  messageType: "ACTION_PROPOSAL",
  content: "Review **the proposed task**.",
  metadata: {
    projectId: PROJECT.id,
    expiresAt: Date.now() + 900000,
    changes: [
      { kind: "Create task", name: "Draft release notes", fields: { estimatedMinutes: 60 } },
    ],
  },
};

async function respond(route: Route, data: unknown, status = 200) {
  const headers = {
    "Access-Control-Allow-Origin":
      (await route.request().headerValue("origin")) ?? "http://localhost:3015",
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  };
  if (status === 204) {
    return route.fulfill({ status, headers });
  }
  if (status >= 400) {
    return route.fulfill({ status, headers, json: { success: false, error: { message: data } } });
  }
  return route.fulfill({ status, headers, json: { success: true, data } });
}

function projectRoutes(path: string) {
  if (path === "/api/auth/me") {
    return { user: { id: "tester", name: "Tester", email: "test@example.test" } };
  }
  if (path === "/api/projects") {
    return { items: [PROJECT] };
  }
  if (path.endsWith("/plan")) return { phases: [], tasks: [], dependencies: [] };
  return [];
}

test("device preferences survive reload and stay separate for each user", async ({ page }) => {
  let userId = "tester";
  let calls = 0;
  await page.route("http://localhost:8787/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() === "OPTIONS") {
      await respond(route, null, 204);
    } else if (path === "/api/auth/me") {
      await respond(route, { user: { id: userId, name: "Tester", email: "test@example.test" } });
    } else if (path === "/api/ai/playground") {
      calls++;
      await respond(route, { text: "OK" });
    } else {
      await respond(route, projectRoutes(path));
    }
  });
  await page.goto("/settings");
  const workspaceName = page.getByRole("textbox", { name: "Name", exact: true });
  await workspaceName.fill("Device workspace");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("button", { name: "Changes saved" })).toBeVisible();
  await page.reload();
  await expect(workspaceName).toHaveValue("Device workspace");
  await page.getByRole("button", { name: "Check connection" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Connected" })).toBeVisible();
  expect(calls).toBe(1);
  userId = "another-tester";
  await page.reload();
  await expect(workspaceName).toHaveValue("My Workspace");
});

test("a viewer can read a shared project without seeing editing actions", async ({ page }) => {
  await page.route("http://localhost:8787/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() === "OPTIONS") {
      await respond(route, null, 204);
    } else if (path === "/api/projects") {
      await respond(route, { items: [{ ...PROJECT, accessRole: "VIEWER" }] });
    } else {
      await respond(route, projectRoutes(path));
    }
  });
  await page.goto(`/project?id=${PROJECT.id}`);
  await expect(page.getByText("Viewer · Read only")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Milestones" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add task" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add milestone" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Restore project" })).toHaveCount(0);
});

async function mockDecision(route: Route, messages: ChatMessage[]) {
  const receipt: ChatMessage = {
    id: "decision-1",
    requestId: PROPOSAL.requestId,
    role: "TOOL",
    messageType: "TOOL_RESULT",
    content: "Project changes applied.",
    metadata: { proposalId: PROPOSAL.id, decision: "confirm" },
  };
  messages.push(receipt);
  await respond(route, receipt);
}

async function mockMessages(route: Route, messages: ChatMessage[]) {
  if (route.request().method() === "GET") {
    const snapshot = [...messages];
    // Let the first history response arrive after the send response.
    if (snapshot.length === 0) await delay(750);
    await respond(route, snapshot);
    return;
  }
  const request = route.request();

  const input: unknown = request.postDataJSON();
  if (
    typeof input !== "object" ||
    !input ||
    !("content" in input) ||
    typeof input.content !== "string"
  ) {
    throw new Error("Missing chat message");
  }
  messages.push(
    {
      id: "user-1",
      requestId: PROPOSAL.requestId,
      role: "USER",
      messageType: "TEXT",
      content: input.content,
      metadata: null,
      toolCalls: [
        { id: 1, name: "get_project_tasks", arguments: '{"offset":0}', result: { total: 3 } },
      ],
    },
    PROPOSAL,
  );
  await route.fulfill({
    status: 200,
    headers: {
      "Access-Control-Allow-Origin":
        (await request.headerValue("origin")) ?? "http://localhost:3015",
      "Access-Control-Allow-Credentials": "true",
      "Content-Type": "text/event-stream",
    },
    body:
      'event: progress\ndata: {"tool":"get_project_tasks"}\n\nevent: complete\ndata: ' +
      JSON.stringify(PROPOSAL) +
      "\n\n",
  });
}

function mockConversationRead(route: Route, path: string, conversation?: Conversation) {
  if (path === PATH) {
    return respond(route, { items: [conversation].filter(Boolean), nextCursor: null });
  }
  return conversation
    ? respond(route, conversation)
    : respond(route, "Conversation not found.", 404);
}

async function mockAssistant(page: Page) {
  let conversation: Conversation | undefined;
  const messages: ChatMessage[] = [];
  await page.route("http://localhost:8787/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    if (method === "OPTIONS") {
      await respond(route, null, 204);
      return;
    }
    if (!path.startsWith(PATH)) {
      await respond(route, projectRoutes(path));
      return;
    }
    if (path.endsWith("/decision")) {
      await mockDecision(route, messages);
      return;
    }
    if (path.endsWith("/messages")) {
      await mockMessages(route, messages);
      return;
    }
    if (method === "POST") {
      conversation = {
        id: "chat-1",
        projectId: PROJECT.id,
        title: "Create a release task",
        updatedAt: PROJECT.updatedAt,
      };
      await respond(route, conversation, 201);
      return;
    }
    if (method === "PATCH" && conversation) {
      const updates = request.postDataJSON() as Partial<Conversation>;
      conversation = { ...conversation, ...updates };
      await respond(route, conversation);
      return;
    }
    if (method === "DELETE") {
      conversation = undefined;
      await respond(route, null, 204);
      return;
    }
    await mockConversationRead(route, path, conversation);
  });
}

test("reviews, confirms, and reopens an Assistant conversation", async ({ page, isMobile }) => {
  await mockAssistant(page);
  await page.goto("/assistant");
  await expect(
    page.getByRole("heading", { name: "How can I help with your project?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Analyze my project." }).click();
  const input = page.getByRole("textbox", { name: "Message Planie" });
  await expect(input).toHaveValue("Analyze my project.");
  await page.getByRole("combobox", { name: "Project context" }).selectOption(PROJECT.id);
  await input.fill("Create a release task");
  await input.press("Shift+Enter");
  await expect(input).toHaveValue("Create a release task\n");
  await input.press("Enter");
  await expect(page.getByText("Draft release notes")).toBeVisible();
  const context = page.getByRole("combobox", { name: "Project context" });
  const confirm = page.getByRole("button", { name: "Confirm changes" });
  await context.selectOption("");
  await expect(confirm).toBeDisabled();
  await context.selectOption(PROJECT.id);
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(page.getByText("Changes applied", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Rename conversation" }).click();
  await page.getByRole("textbox", { name: "Conversation title" }).fill("Release follow-up");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.locator("header").getByText("Release follow-up", { exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\?conversation=chat-1$/);
  await page.reload();
  await expect(page.getByText("Changes applied", { exact: true })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Project context" })).toHaveValue(PROJECT.id);
  const toolResult = page.locator("details").filter({ has: page.getByText('{"offset":0}') });
  await toolResult.locator("summary").click();
  await expect(toolResult.getByText('"total": 3', { exact: false })).toBeVisible();
  page.once("dialog", (dialog) => {
    void dialog.accept();
  });
  await page.getByRole("button", { name: "Delete conversation" }).click();
  await expect(page).toHaveURL(/\/assistant$/);
  if (isMobile) await page.getByRole("button", { name: "Conversation history" }).click();
  await expect(page.getByText("No conversations yet.")).toBeVisible();
});

test("paginates server search and opens a bookmarked conversation outside the current page", async ({
  page,
  isMobile,
}) => {
  const first = {
    id: "chat-first",
    title: "Weekly planning",
    projectId: null,
    updatedAt: PROJECT.updatedAt,
  };
  const next = { ...first, id: "chat-next", title: "Release plan", matchedInMessage: true };
  const seen: { q: string | null; before: string | null }[] = [];
  await page.route("http://localhost:8787/api/**", async (route) => {
    const { pathname, searchParams } = new URL(route.request().url());
    if (route.request().method() === "OPTIONS") return respond(route, null, 204);
    if (pathname === PATH) {
      const q = searchParams.get("q");
      const before = searchParams.get("before");
      seen.push({ q, before });
      return respond(
        route,
        before
          ? { items: [next], nextCursor: null }
          : { items: [first], nextCursor: "1:chat-first" },
      );
    }
    if (pathname === `${PATH}/${next.id}`) return respond(route, next);
    if (pathname.endsWith("/messages")) return respond(route, []);
    return respond(route, projectRoutes(pathname));
  });
  await page.goto(`/assistant?conversation=${next.id}`);
  await expect(page.locator("header").getByText(next.title, { exact: true })).toBeVisible();
  if (isMobile) await page.getByRole("button", { name: "Conversation history" }).click();
  const search = page.getByRole("textbox", { name: "Search conversations" });
  await search.fill("launch");
  await expect.poll(() => seen.some(({ q }) => q === "launch")).toBe(true);
  await page.getByRole("button", { name: "Load more conversations" }).click();
  await expect(
    page.getByRole("button", { name: "Release plan Match in messages" }),
  ).toHaveAttribute("aria-current", "true");
  expect(seen).toContainEqual({ q: "launch", before: "1:chat-first" });
  await page.getByRole("button", { name: "New conversation" }).click();
  await expect(page).toHaveURL(/\/assistant$/);
  await page.goBack();
  await expect(page.locator("header").getByText(next.title, { exact: true })).toBeVisible();
});

test("disables sending from a missing bookmarked conversation", async ({ page }) => {
  await mockAssistant(page);
  await page.goto("/assistant?conversation=missing");
  await expect(
    page.getByRole("alert").filter({ hasText: "Conversation not found." }),
  ).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Message Planie" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Reload conversation" })).toBeVisible();
});

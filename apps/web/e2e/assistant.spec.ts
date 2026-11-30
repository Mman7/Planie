import { expect, test, type Page, type Route } from "@playwright/test";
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

function respond(route: Route, data: unknown, status = 200) {
  const headers = {
    "Access-Control-Allow-Origin": "http://localhost:3015",
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  };
  if (status === 204) {
    return route.fulfill({ status, headers });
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
  return [];
}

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
    await respond(route, messages);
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
    },
    PROPOSAL,
  );
  await route.fulfill({
    status: 200,
    headers: {
      "Access-Control-Allow-Origin": "http://localhost:3015",
      "Access-Control-Allow-Credentials": "true",
      "Content-Type": "text/event-stream",
    },
    body:
      'event: progress\ndata: {"tool":"get_project_tasks"}\n\nevent: complete\ndata: ' +
      JSON.stringify(PROPOSAL) +
      "\n\n",
  });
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
    await respond(route, conversation ? [conversation] : []);
  });
}

test("reviews, confirms, and reopens an Assistant conversation", async ({ page }) => {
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
  await page.reload();
  await page.getByRole("button", { name: "Release follow-up" }).click();
  await expect(page.getByText("Changes applied", { exact: true })).toBeVisible();
  page.once("dialog", (dialog) => {
    void dialog.accept();
  });
  await page.getByRole("button", { name: "Delete conversation" }).click();
  await expect(page.getByText("No conversations yet.")).toBeVisible();
});

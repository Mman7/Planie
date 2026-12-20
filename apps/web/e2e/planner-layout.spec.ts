import { expect, test, type Page, type Route } from "@playwright/test";

const SEED = {
  name: "Planner project",
  description: null,
  color: null,
  dueDate: null,
  startDate: null,
  status: "ACTIVE",
  accessRole: "OWNER",
  priority: "MEDIUM",
  updatedAt: "2026-12-01T00:00:00Z",
};
const WORKSPACE_PROJECT = { ...SEED, id: "planner", name: "Website redesign" };
const PHASE = {
  id: "design",
  projectId: WORKSPACE_PROJECT.id,
  position: 0,
  name: "UI/UX Design",
  description: "Wireframes and mockups",
  startDate: "2026-12-08",
  endDate: "2026-12-15",
};
const TASK = {
  id: "wireframes",
  projectId: WORKSPACE_PROJECT.id,
  phaseId: PHASE.id,
  title: "Wireframes",
  assigneeId: null,
  description: "Create low-fidelity wireframes for core pages.",
  status: "IN_PROGRESS",
  priority: "HIGH",
  startDate: "2026-12-09",
  dueDate: "2026-12-11",
  completedAt: null,
  position: 0,
  estimatedMinutes: 480,
};

async function respond(route: Route, data: unknown, status = 200) {
  const origin = await route.request().headerValue("origin");
  const headers = {
    "Access-Control-Allow-Origin": origin ?? "http://localhost:3015",
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  };
  if (status === 204) return route.fulfill({ status, headers });
  return route.fulfill({ status, headers, json: { success: status < 400, data } });
}

function projectRequest(
  route: Route,
  projects: (typeof WORKSPACE_PROJECT)[],
  searchParams: URLSearchParams,
) {
  if (route.request().method() === "POST") {
    const { name } = route.request().postDataJSON() as { name: string };
    const project = { ...SEED, name, id: `created-${String(projects.length + 1)}` };
    projects.unshift(project);
    return respond(route, project, 201);
  }
  const page = Number(searchParams.get("page") ?? "1");
  const limit = Number(searchParams.get("limit") ?? "20");
  return respond(route, {
    page,
    limit,
    total: projects.length,
    items: projects.slice((page - 1) * limit, page * limit),
  });
}

type MockTask = Omit<typeof TASK, "phaseId" | "startDate" | "dueDate"> & {
  startDate: string | null;
  phaseId: string | null;
  dueDate: string | null;
};

function updateMockTask(route: Route, tasks: Map<string, MockTask>, pathname: string) {
  const task = tasks.get(pathname.split("/").at(-1) ?? "");
  if (!task) return respond(route, null, 404);
  const updated = { ...task, ...(route.request().postDataJSON() as Partial<MockTask>) };
  tasks.set(task.id, updated);
  return respond(route, updated);
}

function mockPlanner(
  page: Page,
  projects: (typeof WORKSPACE_PROJECT)[],
  userId = () => "demo",
  fixtures: {
    tasks?: MockTask[];
    phases?: () => (typeof PHASE)[];
    dependencies?: { taskId: string; dependsOnTaskId: string }[];
  } = {},
) {
  const tasks = new Map((fixtures.tasks ?? [TASK]).map((task) => [task.id, task]));
  const dependencies = fixtures.dependencies ?? [];
  const getPhases = fixtures.phases ?? (() => [PHASE]);
  return page.route("http://localhost:8787/api/**", async (route) => {
    const request = route.request();
    const { pathname, searchParams } = new URL(request.url());
    if (request.method() === "OPTIONS") return respond(route, null, 204);
    if (pathname === "/api/auth/me") {
      return respond(route, {
        user: { id: userId(), name: "Demo Planner", email: "demo@example.test" },
      });
    }
    if (pathname === "/api/projects") return projectRequest(route, projects, searchParams);
    if (pathname === "/api/inbox/refresh")
      return respond(route, { checkedAt: new Date().toISOString() });
    if (pathname === "/api/projects/planner/plan") {
      return respond(route, {
        phases: getPhases(),
        tasks: [...tasks.values()],
        dependencies,
      });
    }
    if (pathname.endsWith("/plan"))
      return respond(route, { phases: [], tasks: [], dependencies: [] });
    if (pathname.startsWith("/api/projects/planner/tasks/") && request.method() === "PATCH") {
      return updateMockTask(route, tasks, pathname);
    }
    return respond(route, []);
  });
}

test("remembers the last accessible project per account and honors direct links", async ({
  page,
  isMobile,
}) => {
  const other = { ...SEED, id: "other", name: "Release schedule" };
  const projects = [WORKSPACE_PROJECT, other];
  let account = "demo";
  await mockPlanner(page, projects, () => account);

  await page.goto("/");
  await navigateFromSidebar(page, isMobile, "My Projects");
  await expect(page).toHaveURL(/\/projects$/);
  await page.getByRole("link", { name: /Release schedule/ }).click();
  await expect(page.getByRole("heading", { name: "Release schedule" })).toBeVisible();
  await navigateFromSidebar(page, isMobile, "Inbox");
  await expect(page).toHaveURL(/\/inbox$/);
  await navigateFromSidebar(page, isMobile, "My Projects");
  await expect(page).toHaveURL(/\/project\?id=other$/);
  await expect(page.getByRole("heading", { name: "Release schedule" })).toBeVisible();

  await page.getByRole("link", { name: "Back to My Projects" }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole("heading", { name: "My Projects" })).toBeVisible();
  await page.goto("/");
  await navigateFromSidebar(page, isMobile, "My Projects");
  await expect(page.getByRole("heading", { name: "Release schedule" })).toBeVisible();
  await page.goto("/project");
  await expect(page.getByRole("heading", { name: "Release schedule" })).toBeVisible();

  account = "second-account";
  await page.goto("/");
  await navigateFromSidebar(page, isMobile, "My Projects");
  await expect(page).toHaveURL(/\/projects$/);

  account = "demo";
  await page.goto("/project?id=planner");
  await expect(page.getByRole("heading", { name: "Website redesign" })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.localStorage.getItem("planie.last-project.demo")))
    .toBe("planner");
  projects.shift();
  await page.goto("/");
  await navigateFromSidebar(page, isMobile, "My Projects");
  await expect(page).toHaveURL(/\/projects$/);
  await page.goto("/project");
  await expect(page).toHaveURL(/\/projects$/);
  await page.goto("/project?id=planner");
  await expect(
    page.getByRole("alert").filter({ hasText: "This project is unavailable." }),
  ).toBeVisible();
});

test("loads the plan once per project and retries a failed plan read from the dashboard", async ({
  page,
}) => {
  await mockPlanner(page, [WORKSPACE_PROJECT, { ...SEED, id: "second", name: "Second project" }]);
  const planReads: string[] = [];
  let fail = true;
  await page.route("**/api/projects/*/plan", (route) => {
    const pathname = new URL(route.request().url()).pathname;
    planReads.push(pathname);
    return fail && pathname.includes("planner") ? respond(route, null, 503) : route.fallback();
  });
  const legacyReads: string[] = [];
  page.on("request", (request) => {
    if (/\/api\/projects\/[^/]+\/(?:phases|tasks|dependencies)$/.test(request.url()))
      legacyReads.push(request.url());
  });
  await page.goto("/");
  await expect(
    page.getByRole("alert").filter({ hasText: "Could not load projects." }),
  ).toBeVisible();
  fail = false;
  planReads.length = 0;
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("link", { name: "Second project", exact: false })).toBeVisible();
  expect(planReads.sort()).toEqual(["/api/projects/planner/plan", "/api/projects/second/plan"]);
  expect(legacyReads).toEqual([]);
});

test("returns to sign-in when a protected request reports an expired session", async ({ page }) => {
  await mockPlanner(page, [WORKSPACE_PROJECT]);
  await page.route("**/api/inbox/activity", (route) => respond(route, null, 401));
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
});

async function mockInitialAiPlan(page: Page) {
  await mockPlanner(page, []);
  await page.route("**/api/projects/created-1/ai/transform", (route) => {
    if (route.request().method() === "OPTIONS") return respond(route, null, 204);
    return respond(route, {
      proposalId: "fixture-proposal",
      expiresAt: "2026-12-01T00:00:00Z",
      proposedProject: { project: { phases: [], tasks: [{ title: "Test the result" }] } },
      changes: { added: [{ type: "task", title: "Test the result" }], updated: [], removed: [] },
      fieldChanges: [],
    });
  });
}

test("requires explicit confirmation before applying an initial AI plan without milestones", async ({
  page,
}) => {
  await mockInitialAiPlan(page);
  let confirmations = 0;
  await page.route("**/api/projects/created-1/ai/transform/confirm", (route) => {
    if (route.request().method() === "OPTIONS") return respond(route, null, 204);
    confirmations += 1;
    return respond(route, {});
  });
  await page.goto("/create");
  await page.getByLabel("What are you planning to build? (optional)").fill("Prepare a local audit");
  await page.getByRole("textbox", { name: "Project name (optional)" }).fill("AI draft");
  await page.getByRole("button", { name: "Create with AI" }).click();
  await expect(page.getByRole("heading", { name: "Review the AI plan" })).toBeVisible();
  await expect(page.getByText("Task: Test the result")).toBeVisible();
  expect(confirmations).toBe(0);
  await page.getByRole("button", { name: "Apply plan" }).click();
  await expect(page).toHaveURL(/\/project\?id=created-1$/);
  expect(confirmations).toBe(1);
});

test("creates a 20-task AI plan and exercises merge, split, and other transformations", async ({
  page,
}) => {
  const aiProjects: (typeof WORKSPACE_PROJECT)[] = [];
  await mockPlanner(page, aiProjects);

  const phaseIds = ["discovery", "design", "delivery", "launch"];
  const taskTitles = Array.from({ length: 20 }, (_, index) => `Launch task ${String(index + 1)}`);
  const phases = phaseIds.map((id, position) => ({
    id,
    projectId: "created-1",
    position,
    name: ["Discovery", "Design", "Delivery", "Launch"][position],
    description: null,
    startDate: null,
    endDate: null,
  }));
  const tasks = taskTitles.map((title, position) => ({
    ...TASK,
    id: `launch-task-${String(position + 1)}`,
    projectId: "created-1",
    phaseId: phaseIds[Math.floor(position / 5)],
    title,
    position,
  }));

  await page.route("**/api/projects/created-1/ai/transform", (route) => {
    if (route.request().method() === "OPTIONS") return respond(route, null, 204);
    return respond(route, {
      proposalId: "created-plan-proposal",
      summary: "Created a 20-task launch plan across four phases.",
      expiresAt: "2026-12-31T23:59:59Z",
      originalProject: { phases: [], tasks: [] },
      proposedProject: {
        project: {
          name: "Launch plan",
          phases: phases.map((phase) => ({
            id: null,
            ref: phase.id,
            name: phase.name,
            startDate: null,
            dueDate: null,
          })),
          tasks: tasks.map((task, index) => ({
            id: null,
            ref: task.id,
            phaseId: null,
            phaseRef: phaseIds[Math.floor(index / 5)],
            title: task.title,
            startDate: "2026-12-18",
            dueDate: "2026-12-20",
          })),
        },
      },
      changes: {
        added: [
          ...phases.map((phase) => ({ type: "phase", name: phase.name })),
          ...tasks.map((task) => ({ type: "task", title: task.title })),
        ],
        updated: [],
        removed: [],
      },
      fieldChanges: [],
    });
  });
  await page.route("**/api/projects/created-1/ai/transform/confirm", (route) =>
    route.request().method() === "OPTIONS"
      ? respond(route, null, 204)
      : respond(route, { confirmed: true }),
  );
  await page.route("**/api/projects/created-1/plan", (route) =>
    respond(route, { phases, tasks, dependencies: [] }),
  );

  await page.goto("/create");
  await page
    .getByLabel("What are you planning to build? (optional)")
    .fill(
      "Create a complete launch plan with at least 20 actionable tasks across discovery, design, delivery, and launch.",
    );
  await page.getByRole("textbox", { name: "Project name (optional)" }).fill("Launch plan");
  await page.getByRole("button", { name: "Create with AI" }).click();

  await expect(page.getByRole("heading", { name: "Review the AI plan" })).toBeVisible();
  await expect(page.getByText("Created a 20-task launch plan across four phases.")).toBeVisible();
  await expect(page.getByText("4 phases · 20 tasks in the proposed project.")).toBeVisible();
  await page.getByRole("button", { name: "Apply plan" }).click();
  await expect(page).toHaveURL(/\/project\?id=created-1$/);
  await expect(page.getByRole("heading", { name: "Launch plan", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Launch task 20", exact: true })).toBeVisible();

  const instructions = [
    "Merge all phases into one delivery phase",
    "Split the delivery phase into smaller phases",
    "Split all large phase tasks into more detailed tasks",
    "Add missing QA, documentation, and rollout tasks",
    "Update task priorities and statuses",
    "Move tasks to the most appropriate phases",
    "Reorder phases and tasks into a practical sequence",
    "Reschedule the delivery dates",
    "Duplicate the launch phase",
    "Remove obsolete planning tasks",
  ];
  const confirmedIds: string[] = [];

  await page.route("**/api/projects/created-1/ai/transform", (route) => {
    if (route.request().method() === "OPTIONS") return respond(route, null, 204);
    const body = route.request().postDataJSON() as { instruction: string };
    const proposalId = `operation-${String(instructions.indexOf(body.instruction) + 1)}`;
    return respond(route, {
      proposalId,
      summary: `Previewed: ${body.instruction}`,
      expiresAt: "2026-12-31T23:59:59Z",
      originalProject: {
        phases: phases.map((phase) => ({ id: phase.id, name: phase.name })),
        tasks: tasks.map((task) => ({ id: task.id, title: task.title })),
      },
      proposedProject: {
        project: {
          name: "Launch plan",
          phases: phases.map((phase) => ({
            id: phase.id,
            ref: null,
            name: phase.name,
            startDate: null,
            dueDate: null,
          })),
          tasks: tasks.map((task) => ({
            id: task.id,
            ref: null,
            phaseId: task.phaseId,
            phaseRef: null,
            title: task.title,
            startDate: "2026-12-18",
            dueDate: "2026-12-20",
          })),
        },
      },
      changes: {
        added:
          body.instruction.startsWith("Add") || body.instruction.startsWith("Duplicate")
            ? [{ type: "task", title: "New AI operation task" }]
            : [],
        updated:
          body.instruction.startsWith("Update") ||
          body.instruction.startsWith("Move") ||
          body.instruction.startsWith("Reorder") ||
          body.instruction.startsWith("Reschedule")
            ? [{ type: "task", id: "launch-task-1", title: "Launch task 1", fields: ["status"] }]
            : [],
        removed:
          body.instruction.startsWith("Remove") || body.instruction.startsWith("Merge")
            ? ["launch-task-20"]
            : [],
      },
      fieldChanges: [],
    });
  });
  await page.route("**/api/projects/created-1/ai/transform/confirm", (route) => {
    if (route.request().method() === "OPTIONS") return respond(route, null, 204);
    const body = route.request().postDataJSON() as { proposalId: string };
    confirmedIds.push(body.proposalId);
    return respond(route, { confirmed: true });
  });

  for (const instruction of instructions) {
    await page.getByRole("button", { name: "Project actions" }).click();
    await page.getByRole("menuitem", { name: "Transform with AI" }).click();
    const dialog = page.getByRole("dialog", { name: "Transform this project" });
    await dialog
      .getByPlaceholder("Add a database design phase and testing tasks…")
      .fill(instruction);
    await dialog.getByRole("button", { name: "Generate preview" }).click();
    await expect(dialog.getByText(`Previewed: ${instruction}`)).toBeVisible();
    await dialog.getByRole("button", { name: "Confirm changes" }).click();
    await expect(dialog).toBeHidden();
  }

  expect(confirmedIds).toEqual([
    "operation-1",
    "operation-2",
    "operation-3",
    "operation-4",
    "operation-5",
    "operation-6",
    "operation-7",
    "operation-8",
    "operation-9",
    "operation-10",
  ]);
});

test("rejecting an AI plan opens the blank project and lets the user create another project", async ({
  page,
}) => {
  await mockInitialAiPlan(page);
  await page.route("**/api/projects/created-1/ai/transform/reject", (route) =>
    route.request().method() === "OPTIONS"
      ? respond(route, null, 204)
      : respond(route, { rejected: true }),
  );
  await page.goto("/create");
  await page.getByLabel("What are you planning to build? (optional)").fill("Prepare a local audit");
  const name = page.getByRole("textbox", { name: "Project name (optional)" });
  await name.fill("First draft");
  await page.getByRole("button", { name: "Create with AI" }).click();
  await page.getByRole("button", { name: "Reject plan" }).click();
  await expect(page).toHaveURL(/\/project\?id=created-1$/);
  await expect(page.getByRole("heading", { name: "First draft", exact: true })).toBeVisible();
  await expect(page.getByText("Test the result")).toBeHidden();
  await expect(
    page.getByText("No unassigned tasks. Tasks without a phase appear here."),
  ).toBeVisible();

  await page.getByRole("link", { name: "Back to My Projects" }).click();
  await page.getByRole("main").getByText("Create project", { exact: true }).click();
  await expect(name).toHaveValue("");
  await name.fill("Second project");
  await page.getByRole("button", { name: "Create project without AI" }).click();
  await expect(page).toHaveURL(/\/project\?id=created-2$/);
  await expect(page.getByRole("heading", { name: "Second project", exact: true })).toBeVisible();
});

test("shows a timeline save error without writing an unchanged undated field", async ({ page }) => {
  const deadlineOnly = {
    ...TASK,
    id: "deadline",
    title: "Deadline only",
    startDate: null,
    position: 1,
  };
  await mockPlanner(page, [WORKSPACE_PROJECT], undefined, { tasks: [TASK, deadlineOnly] });
  const writes: string[] = [];
  await page.route("**/api/projects/planner/tasks/*", (route) => {
    if (route.request().method() === "OPTIONS") return respond(route, null, 204);
    writes.push(new URL(route.request().url()).pathname);
    return respond(route, null, 503);
  });
  await page.goto("/project?id=planner");
  await page.getByRole("button", { name: "Timeline", exact: true }).click();
  await page.getByRole("button", { name: "Fit", exact: true }).click();
  const bar = page.locator('.gantt-task-bar[data-task-id="wireframes"]');
  await bar.scrollIntoViewIfNeeded();
  const bounds = await bar.boundingBox();
  if (!bounds) throw new Error("Timeline bar was not rendered");
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  const distance = Math.max(70, bounds.width * 0.8);
  const direction = x + distance < (page.viewportSize()?.width ?? 0) ? 1 : -1;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + direction * distance, y, { steps: 8 });
  await page.mouse.up();
  await expect(
    page.getByRole("alert").filter({ hasText: "Some dates could not be saved." }),
  ).toBeVisible();
  expect(writes).toEqual(["/api/projects/planner/tasks/wireframes"]);
});

async function navigateFromSidebar(page: Page, isMobile: boolean, name: string) {
  if (isMobile) await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("button", { name, exact: true }).click();
}

test("the dashboard shell renders before dates resolve and reload uses the browser clock", async ({
  page,
}, testInfo) => {
  await mockPlanner(page, [WORKSPACE_PROJECT]);
  await page.clock.setFixedTime(new Date("2026-12-10T12:00:00Z"));

  const response = await page.goto("/");
  expect(response?.ok()).toBe(true);
  const shell = await page.evaluate(
    (html) => {
      const document = new DOMParser().parseFromString(html, "text/html");
      return {
        headings: Array.from(document.querySelectorAll("h1, h2"), (heading) => heading.textContent),
        overdue: Array.from(document.querySelectorAll("dt")).find(
          (label) => label.textContent === "Overdue tasks",
        )?.nextElementSibling?.textContent,
      };
    },
    (await response?.text()) ?? "",
  );
  expect(shell.headings).toEqual(
    expect.arrayContaining([
      expect.stringMatching(/^Good morning/),
      "Recent projects",
      "Upcoming tasks",
    ]),
  );
  expect(shell.overdue).toBe("—");

  const overdue = page.getByText("Overdue tasks", { exact: true }).locator("..").locator("dd");
  const task = page.getByRole("link", { name: /Wireframes/ });
  await expect(page.getByRole("heading", { name: "Good morning, Demo Planner" })).toBeVisible();
  await expect(task).toBeVisible();
  await expect(overdue).toHaveText("0");

  await page.clock.setFixedTime(new Date("2026-12-12T12:00:00Z"));
  await page.reload();
  await expect(page.getByRole("heading", { name: "Good morning, Demo Planner" })).toBeVisible();
  await expect(overdue).toHaveText("1");
  await expect(task).toHaveCount(0);
  await expect(page.getByText("No upcoming tasks.")).toBeVisible();
  if (process.env.PLANNER_CAPTURE)
    await page.screenshot({
      animations: "disabled",
      path: testInfo.outputPath("dashboard-reloaded.png"),
    });
});

test("an upcoming task opens its board and scrolls to a one-second highlight", async ({ page }) => {
  const reviewTask = { ...TASK, status: "IN_REVIEW", position: 10 };
  const precedingTasks = Array.from({ length: 10 }, (_, position) => ({
    ...reviewTask,
    id: `review-${String(position)}`,
    title: `Review task ${String(position)}`,
    dueDate: null,
    position,
  }));
  await mockPlanner(page, [WORKSPACE_PROJECT], undefined, {
    tasks: [...precedingTasks, reviewTask],
  });
  await page.clock.setFixedTime(new Date("2026-12-10T12:00:00Z"));
  await page.goto("/");
  const link = page.getByRole("link", { name: /Wireframes/ });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/project\?id=planner&task=wireframes$/);
  await expect(page.getByRole("button", { name: "Board", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const card = page
    .getByRole("group", { name: "In review" })
    .getByRole("article")
    .filter({ hasText: "Wireframes" });
  await expect(card).toHaveAttribute("data-highlighted", "true");
  await expect(card).toBeInViewport({ ratio: 0.8 });
  await expect(card).not.toHaveAttribute("data-highlighted", "true", { timeout: 2000 });
});

test("a viewer can follow an upcoming task to a read-only board", async ({ page }) => {
  await mockPlanner(page, [{ ...WORKSPACE_PROJECT, accessRole: "VIEWER" }]);
  await page.clock.setFixedTime(new Date("2026-12-10T12:00:00Z"));
  await page.goto("/");
  await page.getByRole("link", { name: /Wireframes/ }).click();
  const board = page.getByRole("region", { name: "Website redesign task board" });
  await expect(board.getByRole("heading", { name: "Wireframes", exact: true })).toBeInViewport();
  await expect(board.getByRole("button", { name: /^(Add task|Drag)/ })).toHaveCount(0);
  await expect(page.getByText("Viewer · Read only")).toBeVisible();
});

test("project health lists overdue tasks and highlights the selected task on the board", async ({
  page,
}, testInfo) => {
  await mockPlanner(page, [WORKSPACE_PROJECT], undefined, {
    tasks: [
      { ...TASK, id: "today", title: "Due today", dueDate: "2026-12-10" },
      { ...TASK, id: "missed", title: "Missed review", dueDate: "2026-12-09" },
      { ...TASK, id: "done", title: "Finished review", dueDate: "2026-12-08", status: "COMPLETED" },
      {
        ...TASK,
        id: "cancelled",
        title: "Cancelled review",
        dueDate: "2026-12-08",
        status: "CANCELLED",
      },
      { ...TASK, id: "older", title: "Earlier review", dueDate: "2026-12-07" },
      { ...TASK, id: "undated", title: "Undated review", dueDate: null },
    ],
  });
  await page.clock.setFixedTime(new Date("2026-12-10T12:00:00Z"));
  await page.goto("/project?id=planner");
  const boardTab = page.getByRole("button", { name: "Board", exact: true });
  const overviewTab = page.getByRole("button", { name: "Overview", exact: true });
  const search = page.getByRole("textbox", { name: "Search tasks" });
  await boardTab.click();
  await search.fill("no matching tasks");
  await overviewTab.click();
  const health = page.getByRole("region", { name: "Project health" });
  await expect(health.getByText("Needs attention")).toBeVisible();
  await expect(health.getByRole("progressbar", { name: "Task completion" })).toBeVisible();
  await expect(health.getByText("1 of 5 tasks done")).toBeVisible();
  await expect(health.getByText("Next due 10 Dec")).toBeVisible();
  await expect(health.getByRole("listitem")).toHaveText([
    /Earlier review\s*3 days late/,
    /Missed review\s*1 day late/,
  ]);
  if (process.env.PLANNER_CAPTURE)
    await health.screenshot({
      animations: "disabled",
      path: testInfo.outputPath("project-health.png"),
    });
  const overdueTask = health.getByRole("button", { name: /Missed review/ });
  const card = page.getByRole("article").filter({ hasText: "Missed review" });
  await overdueTask.click();
  await expect(boardTab).toHaveAttribute("aria-current", "page");
  await expect(card).toHaveAttribute("data-highlighted", "true");
  await expect(card).toBeInViewport();
  await expect(search).toHaveValue("");
  await expect(card).not.toHaveAttribute("data-highlighted", "true", { timeout: 2000 });
  await overviewTab.click();
  await overdueTask.click();
  await expect(card).toHaveAttribute("data-highlighted", "true");
  await overviewTab.click();
  await health.getByRole("button", { name: "View all tasks" }).click();
  await expect(page.getByRole("button", { name: "Tasks", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("creating six projects keeps all projects discoverable beyond the first API page", async ({
  page,
  isMobile,
}, testInfo) => {
  const existing = Array.from({ length: 20 }, (_, index) => ({
    ...SEED,
    id: `seed-${String(index + 1)}`,
    name: `Existing project ${String(index + 1)}`,
  }));
  await mockPlanner(page, existing);
  for (let index = 1; index <= 6; index++) {
    const name = `New project ${String(index)}`;
    await page.goto("/create");
    await expect(page.getByText("Checking your session...", { exact: true })).toBeHidden();
    await page.getByRole("textbox", { name: "Project name (optional)" }).fill(name);
    await page.getByRole("button", { name: "Create project without AI" }).click();
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  }

  await page.goto("/");
  const recent = page.getByRole("region", { name: "Recent projects" });
  await expect(recent.getByRole("link", { name: /New project [2-6]/ })).toHaveCount(5);
  await expect(recent.getByRole("link", { name: /New project 1/ })).toHaveCount(0);
  if (process.env.PLANNER_CAPTURE)
    await page.screenshot({ animations: "disabled", path: testInfo.outputPath("dashboard.png") });
  await recent.getByRole("link", { name: "View all projects" }).click();
  await expect(page.getByRole("heading", { name: "My Projects" })).toBeVisible();
  await expect(page.getByText("26 of 26 projects")).toBeVisible();
  await expect(page.getByRole("link", { name: /New project 1/ })).toBeVisible();
  await page.getByRole("textbox", { name: "Search projects" }).fill("Existing project 20");
  await expect(page.getByText("1 of 26 projects")).toBeVisible();
  await page.getByRole("link", { name: /Existing project 20/ }).click();
  await expect(page.getByRole("heading", { name: "Existing project 20" })).toBeVisible();

  await page.getByRole("link", { name: "Back to My Projects" }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole("heading", { name: "My Projects" })).toBeVisible();
  await page.getByRole("link", { name: /Existing project 20/ }).click();
  await expect(page.getByRole("heading", { name: "Existing project 20" })).toBeVisible();

  await navigateFromSidebar(page, isMobile, "My Projects");
  await expect(page).toHaveURL(/\/project\?id=seed-20$/);
});

test("the project board fits the page and keeps filters and project actions accessible", async ({
  page,
  isMobile,
}, testInfo) => {
  await mockPlanner(page, [WORKSPACE_PROJECT], undefined, {
    phases: () => [{ ...PHASE, name: "Long phase name ".repeat(12) }],
  });
  await page.clock.setFixedTime(new Date("2026-12-10T12:00:00Z"));
  await page.goto("/project?id=planner");
  const boardTab = page.getByRole("button", { name: "Board", exact: true });
  await boardTab.click();
  await expect(boardTab).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "Add task", exact: true })).toHaveCSS(
    "height",
    "44px",
  );

  const board = page.getByRole("region", { name: "Task status columns" });
  const inProgress = board.getByRole("group", { name: "In progress", exact: true });
  const task = inProgress.getByRole("button", { name: "Wireframes", exact: true });
  await expect(task).toBeAttached();
  await expect(inProgress.getByText("Due Dec 11")).toBeAttached();
  await expect(board.getByRole("group")).toHaveCount(5);
  await expect(board.getByText("Nothing here yet").first()).toBeVisible();
  expect(await page.locator("main").evaluate((main) => main.scrollWidth)).toBe(
    await page.locator("main").evaluate((main) => main.clientWidth),
  );
  if (process.env.PLANNER_CAPTURE)
    await page.screenshot({
      animations: "disabled",
      path: testInfo.outputPath("kanban-board.png"),
    });

  const search = page.getByRole("textbox", { name: "Search tasks" });
  await search.fill("unmatched task");
  await expect(task).toHaveCount(0);
  await expect(board.getByText("No matching tasks").first()).toBeVisible();
  await search.fill("wire");
  const filter = page.getByRole("button", { name: /^Filter/ });
  await filter.click();
  const main = page.locator("main");
  await expect(main).toHaveCSS("overflow-x", "hidden");
  expect(await main.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
  await board.hover();
  await page.mouse.wheel(700, 0);
  await expect.poll(() => board.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
  expect(await main.evaluate((element) => element.scrollLeft)).toBe(0);
  expect(await page.evaluate(() => window.scrollX)).toBe(0);
  await page.getByRole("combobox", { name: "Priority", exact: true }).selectOption("LOW");
  await expect(task).toHaveCount(0);
  const clearFilters = page.getByRole("button", { name: "Clear filters" });
  if (isMobile) await clearFilters.tap();
  else await clearFilters.click();
  await filter.click();
  await expect(page.getByRole("region", { name: "Filter tasks" })).toBeHidden();
  await task.click();
  const details = page.getByRole("dialog", { name: "Wireframes" });
  await expect(details).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(details).toBeHidden();

  await page.getByRole("button", { name: "Add task to Cancelled" }).click();
  const createTask = page.getByRole("dialog", { name: "Create task" });
  await expect(createTask.getByText("Cancelled")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(createTask).toBeHidden();
  await page.getByRole("button", { name: "Project actions" }).click();
  await page.getByRole("menuitem", { name: "Transform with AI" }).click();
  await expect(page.getByRole("dialog", { name: "Transform this project" })).toBeVisible();
});

test("the sparkles icon opens and collapses the project Assistant", async ({ page }) => {
  await mockPlanner(page, [WORKSPACE_PROJECT]);
  await page.goto("/project?id=planner");
  await expect(page.getByRole("heading", { name: WORKSPACE_PROJECT.name })).toBeVisible();
  const open = page.getByRole("button", { name: "Open assistant", exact: true });
  const collapse = page.getByRole("button", { name: "Collapse assistant", exact: true });
  await open.click();
  await expect(collapse).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("textbox", { name: "Ask about your plan" })).toBeVisible();
  await collapse.click();
  await expect(collapse).toBeHidden();
  await expect(open).toBeVisible();
});

test("a tall Board scrolls in both directions with the project header fixed", async ({ page }) => {
  const tasks = Array.from({ length: 30 }, (_, position) => ({
    ...TASK,
    id: `board-task-${String(position)}`,
    title: `Planning task ${String(position + 1)}`,
    status: "TODO",
    position,
  }));
  await mockPlanner(page, [WORKSPACE_PROJECT], undefined, { tasks });
  await page.goto("/project?id=planner");
  await page.getByRole("button", { name: "Board", exact: true }).click();
  const heading = page.getByRole("heading", { name: WORKSPACE_PROJECT.name });
  const board = page.getByRole("region", { name: "Task status columns" });
  const main = page.locator("main");
  const pagePositions = () =>
    main.evaluate((element) => [
      element.scrollTop,
      element.scrollLeft,
      window.scrollY,
      window.scrollX,
    ]);
  const headerTop = await heading.evaluate((element) => element.getBoundingClientRect().top);
  const documentOverflow = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
  await expect.poll(documentOverflow).toBe(0);

  await board.hover({ position: { x: 50, y: 60 } });
  await page.mouse.wheel(0, 700);
  await expect.poll(() => board.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await expect.poll(pagePositions).toEqual([0, 0, 0, 0]);

  await page.mouse.wheel(700, 0);
  await expect.poll(() => board.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
  expect(await documentOverflow()).toBe(0);
  expect(await pagePositions()).toEqual([0, 0, 0, 0]);
  expect(await heading.evaluate((element) => element.getBoundingClientRect().top)).toBe(headerTop);
  expect(
    await board.evaluate((element) => element.getBoundingClientRect().bottom),
  ).toBeLessThanOrEqual(await page.evaluate(() => window.innerHeight));
});

test("a task can be moved between board columns from the keyboard", async ({ page }) => {
  await mockPlanner(page, [WORKSPACE_PROJECT]);
  await page.goto("/project?id=planner");
  await page.getByRole("button", { name: "Board", exact: true }).click();

  const handle = page.getByRole("button", { name: "Drag Wireframes" });
  const inReview = page.getByRole("group", { name: "In review", exact: true });
  const movedTask = inReview.getByRole("button", { name: "Wireframes", exact: true });
  await handle.scrollIntoViewIfNeeded();
  await handle.press("Space");
  await expect(
    page.getByRole("status").filter({ hasText: "moved over droppable area wireframes" }),
  ).toHaveCount(1);
  await expect(async () => {
    if (!(await movedTask.isVisible())) await page.keyboard.press("ArrowRight");
    await expect(movedTask).toBeVisible({ timeout: 300 });
  }).toPass({ timeout: 5000 });
  const savedMove = page.waitForResponse(
    (response) =>
      response.url().endsWith("/tasks/wireframes") && response.request().method() === "PATCH",
  );
  await page.keyboard.press("Space");
  expect((await savedMove).ok()).toBe(true);
  await expect(movedTask).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Board", exact: true }).click();
  await expect(movedTask).toBeAttached();
});

test("completed and cancelled board cards have distinct status treatments", async ({
  page,
}, testInfo) => {
  await mockPlanner(page, [WORKSPACE_PROJECT], undefined, {
    tasks: [
      { ...TASK, id: "finished", title: "Approved wireframes", status: "COMPLETED" },
      { ...TASK, id: "cancelled", title: "Retired wireframes", status: "CANCELLED" },
    ],
  });
  await page.goto("/project?id=planner");
  await page.getByRole("button", { name: "Board", exact: true }).click();
  const completed = page
    .getByRole("group", { name: "Completed", exact: true })
    .getByRole("article");
  const cancelled = page
    .getByRole("group", { name: "Cancelled", exact: true })
    .getByRole("article");
  await expect(completed.getByText("Completed", { exact: true })).toBeVisible();
  await expect(cancelled.getByText("Cancelled", { exact: true })).toBeVisible();
  await expect(completed).toHaveCSS("border-top-style", "solid");
  await expect(cancelled).toHaveCSS("border-top-style", "dashed");
  await expect(completed.getByText("Approved wireframes")).toHaveCSS(
    "text-decoration-line",
    "none",
  );
  await expect(cancelled.getByText("Retired wireframes")).toHaveCSS(
    "text-decoration-line",
    "line-through",
  );
  if (process.env.PLANNER_CAPTURE) {
    await completed.scrollIntoViewIfNeeded();
    await completed.screenshot({
      animations: "disabled",
      path: testInfo.outputPath("completed-card.png"),
    });
    await cancelled.scrollIntoViewIfNeeded();
    await cancelled.screenshot({
      animations: "disabled",
      path: testInfo.outputPath("cancelled-card.png"),
    });
  }
});

test("To do can show only unblocked tasks in ascending due date order", async ({
  page,
  isMobile,
}, testInfo) => {
  const todo = { ...TASK, status: "TODO" };
  await mockPlanner(page, [WORKSPACE_PROJECT], undefined, {
    tasks: [
      { ...todo, id: "later", title: "Later task", dueDate: "2026-12-12", position: 0 },
      { ...todo, id: "blocked", title: "Blocked task", dueDate: "2026-12-09", position: 1 },
      { ...todo, id: "undated", title: "Undated task", dueDate: null, position: 2 },
      { ...todo, id: "soon", title: "Soon task", dueDate: "2026-12-10", position: 3 },
      TASK,
    ],
    dependencies: [{ taskId: "blocked", dependsOnTaskId: TASK.id }],
  });
  await page.goto("/project?id=planner");
  await page.getByRole("button", { name: "Board", exact: true }).click();

  const toDo = page.getByRole("group", { name: "To do", exact: true });
  const titles = toDo.getByRole("heading", { level: 3 });
  const manualOrder = ["Later task", "Blocked task", "Undated task", "Soon task"];
  await expect(titles).toHaveText(manualOrder);
  await expect(toDo.getByText("Blocked", { exact: true })).toBeVisible();
  const order = toDo.getByRole("button", { name: /^To do task order:/ });
  const addTask = toDo.getByRole("button", { name: "Add task to To do", exact: true });
  const selectorBox = await order.boundingBox();
  const buttonBox = await addTask.boundingBox();
  if (!selectorBox || !buttonBox) throw new Error("To do header controls are not rendered");
  expect(selectorBox.x + selectorBox.width).toBeLessThan(buttonBox.x);
  expect(selectorBox.y + selectorBox.height / 2).toBeCloseTo(buttonBox.y + buttonBox.height / 2);
  if (isMobile) await order.tap();
  else await order.click();
  const manual = page.getByRole("menuitemradio", { name: "Manual order" });
  const unblocked = page.getByRole("menuitemradio", { name: "Unblocked · earliest due" });
  await expect(manual).toHaveAttribute("aria-checked", "true");
  if (process.env.PLANNER_CAPTURE)
    await page.screenshot({
      animations: "disabled",
      path: testInfo.outputPath("todo-order-menu.png"),
    });
  if (isMobile) await unblocked.tap();
  else await unblocked.click();
  await expect(titles).toHaveText(["Soon task", "Later task", "Undated task"]);
  await expect(order).toHaveText("Unblocked");
  await expect(manual).toBeHidden();
  await expect(
    page
      .getByRole("group", { name: "In progress" })
      .getByRole("button", { name: "Wireframes", exact: true }),
  ).toBeAttached();
  if (isMobile) await order.tap();
  else await order.click();
  await expect(unblocked).toHaveAttribute("aria-checked", "true");
  if (isMobile) await manual.tap();
  else await manual.click();
  await expect(titles).toHaveText(manualOrder);
});

test("the Tasks list can drag an unassigned task into a phase and save the move", async ({
  page,
}) => {
  const unassigned = { ...TASK, id: "notes", title: "Design notes", phaseId: null };
  await mockPlanner(page, [WORKSPACE_PROJECT], undefined, { tasks: [TASK, unassigned] });
  await page.goto("/project?id=planner");
  const phase = page.getByRole("group", { name: PHASE.name });
  const unassignedGroup = page.getByRole("group", { name: "Unassigned Tasks" });
  const handle = unassignedGroup.getByRole("button", { name: "Drag Design notes" });
  const movedTask = phase.getByRole("button", { name: "Design notes", exact: true });
  await handle.press("Space");
  await expect(
    page.getByRole("status").filter({ hasText: "moved over droppable area notes" }),
  ).toHaveCount(1);
  await expect(async () => {
    if (!(await movedTask.isVisible())) await page.keyboard.press("ArrowUp");
    await expect(movedTask).toBeVisible({ timeout: 300 });
  }).toPass({ timeout: 5000 });
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith("/tasks/notes") && response.request().method() === "PATCH",
  );
  await page.keyboard.press("Space");
  const response = await saved;
  expect(response.ok()).toBe(true);
  expect(response.request().postDataJSON()).toMatchObject({ phaseId: PHASE.id });
  await expect(movedTask).toBeVisible();
  await expect(
    unassignedGroup.getByRole("button", { name: "Design notes", exact: true }),
  ).toHaveCount(0);
  await page.reload();
  await expect(movedTask).toBeVisible();
});

test("dragging a task row reorders tasks inside its phase", async ({ page }) => {
  const second = { ...TASK, id: "notes", title: "Design notes", position: 1 };
  await mockPlanner(page, [WORKSPACE_PROJECT], undefined, { tasks: [TASK, second] });
  await page.goto("/project?id=planner");
  const phase = page.getByRole("group", { name: PHASE.name });
  const titles = phase.getByRole("button", { name: /^(Wireframes|Design notes)$/ });
  const source = phase.getByRole("button", { name: "Drag Design notes" });
  const target = phase.getByRole("button", { name: "Drag Wireframes" });
  await expect(titles).toHaveText(["Wireframes", "Design notes"]);
  const saved = Promise.all(
    [TASK.id, second.id].map((id) =>
      page.waitForResponse(
        (response) =>
          response.url().endsWith(`/tasks/${id}`) && response.request().method() === "PATCH",
      ),
    ),
  );
  const start = await source.boundingBox();
  const end = await target.boundingBox();
  expect(start).not.toBeNull();
  expect(end).not.toBeNull();
  if (!start || !end) throw new Error("Task drag handles are outside the board");
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 12 });
  await expect(titles).toHaveText(["Design notes", "Wireframes"]);
  await page.mouse.up();
  expect((await saved).every((response) => response.ok())).toBe(true);
  await page.reload();
  await expect(titles).toHaveText(["Design notes", "Wireframes"]);
});

test("dragging expanded and collapsed phases preserves their size and saves the order", async ({
  page,
}) => {
  const development = { ...PHASE, id: "development", name: "Development", position: 1 };
  const implementation = {
    ...TASK,
    id: "implementation",
    title: "Build screens",
    phaseId: development.id,
  };
  let phases = [PHASE, development];
  await mockPlanner(page, [WORKSPACE_PROJECT], undefined, {
    tasks: [TASK, implementation],
    phases: () => phases,
  });
  await page.route("**/api/projects/planner/phases/reorder", (route) => {
    if (route.request().method() === "OPTIONS") return respond(route, null, 204);
    const { phaseIds } = route.request().postDataJSON() as { phaseIds: string[] };
    phases = phaseIds.flatMap((id, position) => {
      const phase = phases.find((item) => item.id === id);
      return phase ? [{ ...phase, position }] : [];
    });
    return respond(route, phases);
  });

  await page.goto("/project?id=planner");
  const phase = page.getByRole("group", { name: PHASE.name });
  const collapsedPhase = page.getByRole("group", { name: development.name });
  const row = phase.getByRole("button", { name: TASK.title, exact: true });
  const firstHandle = page.getByRole("button", { name: `Drag phase ${PHASE.name}` });
  const secondHandle = page.getByRole("button", { name: `Drag phase ${development.name}` });
  const headings = page.getByRole("heading", {
    name: /^(UI\/UX Design|Development|Unassigned Tasks)$/,
  });
  await expect(headings).toHaveText([PHASE.name, development.name, "Unassigned Tasks"]);
  await collapsedPhase.getByRole("button", { name: "Collapse Development" }).click();
  const start = await firstHandle.boundingBox();
  const end = await secondHandle.boundingBox();
  const rowBeforeDrag = await row.boundingBox();
  const expandedHeight = (await phase.boundingBox())?.height;
  const collapsedHeight = (await collapsedPhase.boundingBox())?.height;
  if (!start || !end || !rowBeforeDrag || !expandedHeight || !collapsedHeight)
    throw new Error("Expected both phases to have drag handles and a rendered height");
  expect(expandedHeight).toBeGreaterThan(collapsedHeight);

  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 16 });
  await expect(phase).toHaveAttribute("data-dragging", "true");
  await expect(
    page.getByRole("status").filter({ hasText: "moved over droppable area development" }),
  ).toHaveCount(1);
  await expect.poll(async () => (await phase.boundingBox())?.height).toBeCloseTo(expandedHeight);
  await expect
    .poll(async () => (await collapsedPhase.boundingBox())?.height)
    .toBeCloseTo(collapsedHeight);
  await expect.poll(async () => (await row.boundingBox())?.y).toBeGreaterThan(rowBeforeDrag.y + 30);

  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith("/phases/reorder") && response.request().method() === "PATCH",
  );
  await page.mouse.up();
  const response = await saved;
  expect(response.ok()).toBe(true);
  expect(response.request().postDataJSON()).toEqual({ phaseIds: [development.id, PHASE.id] });
  await expect(headings).toHaveText([development.name, PHASE.name, "Unassigned Tasks"]);
  await expect(collapsedPhase.getByRole("button", { name: "Expand Development" })).toBeVisible();
  await page.reload();
  await expect(headings).toHaveText([development.name, PHASE.name, "Unassigned Tasks"]);
  await expect(row).toBeVisible();

  await collapsedPhase.getByRole("button", { name: "Collapse Development" }).click();
  await secondHandle.scrollIntoViewIfNeeded();
  await secondHandle.press("Space");
  await expect(collapsedPhase).toHaveAttribute("data-dragging", "true");
  const destination = page
    .getByRole("status")
    .filter({ hasText: "moved over droppable area design" });
  await expect(async () => {
    if ((await destination.count()) === 0) await page.keyboard.press("ArrowDown");
    await expect(destination).toHaveCount(1, { timeout: 300 });
  }).toPass({ timeout: 5000 });
  await expect
    .poll(async () => (await collapsedPhase.boundingBox())?.height)
    .toBeCloseTo(collapsedHeight);
  await expect.poll(async () => (await phase.boundingBox())?.height).toBeCloseTo(expandedHeight);
  const keyboardSaved = page.waitForResponse(
    (result) => result.url().endsWith("/phases/reorder") && result.request().method() === "PATCH",
  );
  await page.keyboard.press("Space");
  expect((await keyboardSaved).ok()).toBe(true);
  await expect(headings).toHaveText([PHASE.name, development.name, "Unassigned Tasks"]);
});

test("edits a task from a collapsible phase and retries its time log", async ({
  page,
}, testInfo) => {
  await mockPlanner(page, [WORKSPACE_PROJECT]);
  let timeLogAvailable = false;
  await page.route("**/api/projects/*/tasks/*/time-entries", (route) =>
    timeLogAvailable ? respond(route, { entries: [], totalMinutes: 0 }) : respond(route, null, 503),
  );
  await page.goto("/project?id=planner");
  const title = page.getByRole("button", { name: "Wireframes", exact: true });
  await expect(title).toBeVisible();
  if (process.env.PLANNER_CAPTURE)
    await page.screenshot({ animations: "disabled", path: testInfo.outputPath("tasks.png") });
  await page.getByRole("button", { name: "Collapse UI/UX Design" }).click();
  await expect(title).toHaveCount(0);
  await page.getByRole("button", { name: "Expand UI/UX Design" }).click();
  await title.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveAccessibleName("Wireframes");
  await expect(dialog.getByText("Website redesign / UI/UX Design")).toBeVisible();
  await expect(dialog.getByText("Dec 9 → Dec 11 · 8h")).toBeVisible();
  if (process.env.PLANNER_CAPTURE)
    await page.screenshot({ animations: "disabled", path: testInfo.outputPath("task-dialog.png") });
  await dialog.getByText("Time log", { exact: true }).click();
  await expect(dialog.getByText("Unable to load time entries")).toBeVisible({ timeout: 10_000 });
  timeLogAvailable = true;
  await dialog.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(dialog.getByText("Total time: 0 minutes")).toBeVisible();
  await dialog.getByRole("textbox", { name: "Task title" }).fill("Updated wireframes");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("button", { name: "Updated wireframes", exact: true })).toBeVisible();
});

test("a long conversation history leaves the Assistant composer in the viewport", async ({
  page,
  isMobile,
}, testInfo) => {
  await mockPlanner(page, [WORKSPACE_PROJECT]);
  await page.route("**/api/assistant/conversations", (route) =>
    respond(route, {
      items: Array.from({ length: 36 }, (_, index) => ({
        id: `conversation-${String(index)}`,
        projectId: null,
        title: `Conversation ${String(index + 1)} with a title that needs to fit the sidebar`,
        updatedAt: SEED.updatedAt,
      })),
      nextCursor: null,
    }),
  );
  await page.goto("/assistant");
  if (isMobile) await page.getByRole("button", { name: "Conversation history" }).click();
  const history = page.getByRole("complementary", { name: "Conversation history" });
  await expect(history.getByRole("button", { name: /Conversation 36 with/ })).toHaveCount(1);
  await expect(page.getByRole("textbox", { name: "Message Planie" })).toBeInViewport({ ratio: 1 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(page.viewportSize()?.width);
  if (process.env.PLANNER_CAPTURE)
    await page.screenshot({ animations: "disabled", path: testInfo.outputPath("assistant.png") });
});

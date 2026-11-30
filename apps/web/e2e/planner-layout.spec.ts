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

type MockTask = Omit<typeof TASK, "phaseId" | "dueDate"> & {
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
    dependencies?: { taskId: string; dependsOnTaskId: string }[];
  } = {},
) {
  const tasks = new Map((fixtures.tasks ?? [TASK]).map((task) => [task.id, task]));
  const dependencies = fixtures.dependencies ?? [];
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
    if (pathname === "/api/projects/planner/phases") return respond(route, [PHASE]);
    if (pathname === "/api/projects/planner/dependencies") return respond(route, dependencies);
    if (pathname === "/api/projects/planner/tasks") return respond(route, [...tasks.values()]);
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
  await mockPlanner(page, [WORKSPACE_PROJECT]);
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
  await mockPlanner(page, [WORKSPACE_PROJECT], undefined, { tasks: [TASK, implementation] });
  let phases = [PHASE, development];
  await page.route("**/api/projects/planner/phases", (route) => respond(route, phases));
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
  await page.route("**/time-entries", (route) =>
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
  await expect(dialog.getByText("Unable to load time entries")).toBeVisible();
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
    respond(
      route,
      Array.from({ length: 36 }, (_, index) => ({
        id: `conversation-${String(index)}`,
        projectId: null,
        title: `Conversation ${String(index + 1)} with a title that needs to fit the sidebar`,
        updatedAt: SEED.updatedAt,
      })),
    ),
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

// This script seeds the API with demo data for local development and testing.
// this script require the backend api runnning for make sure the data is seeded correctly.
import process from "node:process";

const apiUrl = process.env.API_URL ?? "http://localhost:8787";
const seedTarget = new URL(apiUrl);
if (
  !["http:", "https:"].includes(seedTarget.protocol) ||
  !["localhost", "127.0.0.1", "[::1]"].includes(seedTarget.hostname)
) {
  throw new Error("The demo seed requires a loopback API_URL.");
}
const origin = process.env.CORS_ORIGIN ?? "http://localhost:3000";
const credentials = {
  name: "Demo Planner",
  email: process.env.SEED_EMAIL ?? "demo@ai-project-planner.local",
  password: process.env.SEED_PASSWORD ?? "DemoPlanner123!",
};

let cookie = "";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function requireUuid(id, entity) {
  if (typeof id !== "string" || !UUID_PATTERN.test(id)) {
    throw new Error(`The API returned an invalid ${entity} ID: ${String(id)}`);
  }
  return id;
}

function updateCookie(response) {
  const cookies = response.headers.getSetCookie?.() ?? [];
  if (cookies.length > 0) {
    cookie = cookies.map((value) => value.split(";", 1)[0]).join("; ");
  }
}

async function request(path, options = {}) {
  const headers = new Headers(options.headers);
  if (!headers.has("origin")) headers.set("origin", origin);
  if (options.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  if (cookie) headers.set("cookie", cookie);

  const response = await fetch(`${apiUrl}${path}`, { ...options, headers, redirect: "error" });
  updateCookie(response);
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const message = body?.error?.message ?? body?.message ?? response.statusText;
    throw new Error(`${options.method ?? "GET"} ${path} failed (${response.status}): ${message}`);
  }
  return body;
}

async function authenticate() {
  console.log(`Authenticating demo account ${credentials.email}...`);
  const signUp = await fetch(`${apiUrl}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify(credentials),
    redirect: "error",
  });
  updateCookie(signUp);

  if (signUp.ok) {
    console.log("Created demo account and signed in.");
    return;
  }

  console.log("Demo account already exists; signing in...");
  await request("/api/auth/sign-in/email", {
    method: "POST",
    body: JSON.stringify({ email: credentials.email, password: credentials.password }),
  });
  console.log("Signed in.");
}

async function createProject(project) {
  const projects = (await request("/api/projects?limit=100")).data.items;
  const existing = projects.find((item) => item.name === project.name);
  if (existing) {
    console.log(`Skipping project "${project.name}" (already exists).`);
    return;
  }

  console.log(`Creating project "${project.name}"...`);
  const createdProject = (
    await request("/api/projects", {
      method: "POST",
      body: JSON.stringify({
        name: project.name,
        description: project.description,
        color: project.color,
        icon: project.icon,
        status: project.status,
        priority: project.priority,
        startDate: project.startDate,
        dueDate: project.dueDate,
      }),
    })
  ).data;
  requireUuid(createdProject.id, "project");

  const phaseIds = {};
  for (const phase of project.phases) {
    console.log(`  Creating phase "${phase.name}"...`);
    const createdPhase = (
      await request(`/api/projects/${createdProject.id}/phases`, {
        method: "POST",
        body: JSON.stringify({
          name: phase.name,
          description: phase.description,
          position: phase.position,
          startDate: phase.startDate,
          endDate: phase.endDate ?? phase.dueDate,
        }),
      })
    ).data;
    phaseIds[phase.key] = requireUuid(createdPhase.id, "phase");
  }

  const taskIds = {};
  for (const task of project.tasks) {
    console.log(`  Creating task "${task.title}"...`);
    const createdTask = (
      await request(`/api/projects/${createdProject.id}/tasks`, {
        method: "POST",
        body: JSON.stringify({
          phaseId: task.phaseKey ? phaseIds[task.phaseKey] : undefined,
          title: task.title,
          description: task.description,
          status: task.status,
          priority: task.priority,
          startDate: task.startDate,
          dueDate: task.dueDate,
          estimatedMinutes: task.estimatedMinutes,
          actualMinutes: task.actualMinutes,
          position: task.position,
        }),
      })
    ).data;
    taskIds[task.key] = requireUuid(createdTask.id, "task");
  }

  for (const dependency of project.dependencies) {
    console.log(`  Adding dependency for "${dependency.taskKey}"...`);
    await request(
      `/api/projects/${createdProject.id}/tasks/${taskIds[dependency.taskKey]}/dependencies`,
      {
        method: "POST",
        body: JSON.stringify({ dependsOnTaskId: taskIds[dependency.dependsOnTaskKey] }),
      },
    );
  }
  console.log(`Created project "${project.name}".`);
}

const projects = [
  {
    name: "Mobile App Launch",
    description: "Launch a booking app for local fitness classes.",
    color: "#7663c8",
    icon: "smartphone",
    status: "ACTIVE",
    priority: "HIGH",
    startDate: "2026-12-01",
    dueDate: "2027-02-28",
    phases: [
      {
        key: "discovery",
        name: "Discovery",
        description: "Understand users and validate the first release.",
        position: 0,
        startDate: "2026-12-01",
        dueDate: "2026-12-14",
      },
      {
        key: "build",
        name: "Build",
        description: "Implement the core booking experience.",
        position: 1,
        startDate: "2026-12-15",
        dueDate: "2027-02-07",
      },
      {
        key: "launch",
        name: "Launch",
        description: "Prepare the beta release and measure adoption.",
        position: 2,
        startDate: "2027-02-08",
        dueDate: "2027-02-28",
      },
    ],
    tasks: [
      {
        key: "interviews",
        title: "Interview five target users",
        description: "Capture booking habits, pain points, and must-have features.",
        phaseKey: "discovery",
        status: "COMPLETED",
        priority: "HIGH",
        startDate: "2026-12-01",
        dueDate: "2026-12-05",
        estimatedMinutes: 600,
        actualMinutes: 540,
        position: 0,
      },
      {
        key: "wireframes",
        title: "Create onboarding wireframes",
        description: "Design the first-run flow from sign-up through class booking.",
        phaseKey: "discovery",
        status: "IN_PROGRESS",
        priority: "HIGH",
        startDate: "2026-12-06",
        dueDate: "2026-12-14",
        estimatedMinutes: 480,
        position: 1,
      },
      {
        key: "booking-api",
        title: "Implement class booking API",
        description: "Support class availability, reservations, and cancellation.",
        phaseKey: "build",
        status: "TODO",
        priority: "URGENT",
        startDate: "2026-12-15",
        dueDate: "2027-01-10",
        estimatedMinutes: 1200,
        position: 0,
      },
      {
        key: "payments",
        title: "Add payment integration",
        description: "Connect checkout and handle failed payments gracefully.",
        phaseKey: "build",
        status: "TODO",
        priority: "HIGH",
        startDate: "2027-01-11",
        dueDate: "2027-01-24",
        estimatedMinutes: 900,
        position: 1,
      },
      {
        key: "beta",
        title: "Run private beta",
        description: "Invite a small group of customers and collect launch feedback.",
        phaseKey: "launch",
        status: "TODO",
        priority: "MEDIUM",
        startDate: "2027-02-08",
        dueDate: "2027-02-21",
        estimatedMinutes: 600,
        position: 0,
      },
    ],
    dependencies: [
      { taskKey: "wireframes", dependsOnTaskKey: "interviews" },
      { taskKey: "booking-api", dependsOnTaskKey: "wireframes" },
      { taskKey: "payments", dependsOnTaskKey: "booking-api" },
      { taskKey: "beta", dependsOnTaskKey: "payments" },
    ],
  },
  {
    name: "Website Redesign",
    description: "Create a clearer marketing site for a growing studio.",
    color: "#2d8c83",
    icon: "globe",
    status: "PLANNING",
    priority: "MEDIUM",
    startDate: "2027-01-04",
    dueDate: "2027-02-12",
    phases: [
      {
        key: "content",
        name: "Content",
        description: "Clarify the message and page structure.",
        position: 0,
        startDate: "2027-01-04",
        dueDate: "2027-01-15",
      },
      {
        key: "design",
        name: "Design",
        description: "Shape the visual system and key pages.",
        position: 1,
        startDate: "2027-01-18",
        dueDate: "2027-01-29",
      },
      {
        key: "delivery",
        name: "Delivery",
        description: "Build, review, and publish the new site.",
        position: 2,
        startDate: "2027-02-01",
        dueDate: "2027-02-12",
      },
    ],
    tasks: [
      {
        key: "audit",
        title: "Audit existing site",
        description: "Review analytics, navigation, and content gaps.",
        phaseKey: "content",
        status: "TODO",
        priority: "MEDIUM",
        startDate: "2027-01-04",
        dueDate: "2027-01-08",
        estimatedMinutes: 360,
        position: 0,
      },
      {
        key: "messaging",
        title: "Approve homepage messaging",
        description: "Agree on the headline, proof points, and primary CTA.",
        phaseKey: "content",
        status: "TODO",
        priority: "HIGH",
        startDate: "2027-01-11",
        dueDate: "2027-01-15",
        estimatedMinutes: 240,
        position: 1,
      },
      {
        key: "prototype",
        title: "Prototype homepage",
        description: "Create a responsive homepage prototype for review.",
        phaseKey: "design",
        status: "TODO",
        priority: "HIGH",
        startDate: "2027-01-18",
        dueDate: "2027-01-29",
        estimatedMinutes: 720,
        position: 0,
      },
      {
        key: "build",
        title: "Build and publish site",
        description: "Implement approved pages and complete the launch checklist.",
        phaseKey: "delivery",
        status: "TODO",
        priority: "MEDIUM",
        startDate: "2027-02-01",
        dueDate: "2027-02-12",
        estimatedMinutes: 1200,
        position: 0,
      },
    ],
    dependencies: [
      { taskKey: "messaging", dependsOnTaskKey: "audit" },
      { taskKey: "prototype", dependsOnTaskKey: "messaging" },
      { taskKey: "build", dependsOnTaskKey: "prototype" },
    ],
  },
  {
    name: "Task Split Replacement Demo",
    description:
      "A focused sample project for trying project-wide AI task breakdown and replacement dependency mapping.",
    color: "#c47739",
    icon: "layers",
    status: "ACTIVE",
    priority: "HIGH",
    startDate: "2027-01-05",
    dueDate: "2027-02-26",
    phases: [
      {
        key: "planning",
        name: "Product Planning",
        description: "Confirm the user journey and product requirements.",
        position: 0,
        startDate: "2027-01-05",
        endDate: "2027-01-16",
      },
      {
        key: "implementation",
        name: "Implementation",
        description: "Deliver the customer portal across interface and service work.",
        position: 1,
        startDate: "2027-01-19",
        endDate: "2027-02-13",
      },
      {
        key: "verification",
        name: "Verification",
        description: "Validate the integrated portal and prepare the release.",
        position: 2,
        startDate: "2027-02-16",
        endDate: "2027-02-26",
      },
    ],
    tasks: [
      {
        key: "journey",
        title: "Approve customer portal user journeys",
        description: "Approve the sign-in, account, and booking journeys for the first release.",
        phaseKey: "planning",
        status: "TODO",
        priority: "HIGH",
        startDate: "2027-01-05",
        dueDate: "2027-01-09",
        estimatedMinutes: 240,
        position: 0,
      },
      {
        key: "portal-ui",
        title: "Design and implement every customer portal screen",
        description:
          "Turn the approved journeys into a complete responsive portal, including navigation, account management, booking flows, empty states, and error handling.",
        phaseKey: "implementation",
        status: "TODO",
        priority: "HIGH",
        startDate: "2027-01-19",
        dueDate: "2027-02-06",
        estimatedMinutes: 1800,
        position: 0,
      },
      {
        key: "portal-service",
        title: "Build all portal services and connect them to the application",
        description:
          "Implement the portal APIs, persistence, authentication checks, booking rules, failure handling, and integration with the application.",
        phaseKey: "implementation",
        status: "TODO",
        priority: "URGENT",
        startDate: "2027-01-19",
        dueDate: "2027-02-13",
        estimatedMinutes: 2100,
        position: 1,
      },
      {
        key: "release-check",
        title: "Verify the integrated customer portal release",
        description: "Check the complete customer journeys and confirm release readiness.",
        phaseKey: "verification",
        status: "TODO",
        priority: "HIGH",
        startDate: "2027-02-16",
        dueDate: "2027-02-26",
        estimatedMinutes: 480,
        position: 0,
      },
    ],
    dependencies: [
      { taskKey: "portal-ui", dependsOnTaskKey: "journey" },
      { taskKey: "portal-service", dependsOnTaskKey: "journey" },
      { taskKey: "release-check", dependsOnTaskKey: "portal-ui" },
      { taskKey: "release-check", dependsOnTaskKey: "portal-service" },
    ],
  },
];

try {
  await authenticate();
  for (const project of projects) await createProject(project);
  console.log("Demo seed completed.");
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.stderr.write(
    `Make sure the API is running at ${apiUrl} and local migrations have been applied.\n`,
  );
  process.exitCode = 1;
}

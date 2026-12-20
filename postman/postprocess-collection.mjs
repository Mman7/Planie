import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, URL } from "node:url";
import process from "node:process";

const collectionPath = fileURLToPath(
  new URL("./ai-project-planner.postman_collection.json", import.meta.url),
);
const collection = JSON.parse(await readFile(collectionPath, "utf8"));
const seedName = process.env.SEED_NAME ?? "Demo Planner";
const seedEmail = process.env.SEED_EMAIL ?? "demo@ai-project-planner.local";
const seedPassword = process.env.SEED_PASSWORD ?? "DemoPlanner123!";
const REGISTER_NAME = "Register with email";
const LOGIN_NAME = "Login with email";
const LOGOUT_NAME = "Logout";

const saveSessionCookie = [
  'const headers = pm.response.headers.all().filter((header) => header.key.toLowerCase() === "set-cookie");',
  'let cookiePair = "";',
  "for (const header of headers) {",
  "  const match = header.value.match(/((?:__Secure-|__Host-)?better-auth\\.session_token=[^;,\\s]+)/i);",
  "  if (match) { cookiePair = match[1]; break; }",
  "}",
  "if (cookiePair) {",
  '  pm.collectionVariables.set("sessionCookie", cookiePair);',
  "} else {",
  '  console.warn("No session cookie found. Set sessionCookie to the full cookie name=value pair from the response Cookies tab.");',
  "}",
];

function walk(items) {
  for (const item of items ?? []) {
    if (item.request) updateRequestItem(item);
    walk(item.item);
  }
}

function updateRequestItem(item) {
  const request = item.request;
  addSessionCookieHeader(request);
  addOriginHeader(request);
  if (item.name === REGISTER_NAME)
    setCredentialBody(item, { name: seedName, email: seedEmail, password: seedPassword });
  if (item.name === LOGIN_NAME)
    setCredentialBody(item, { email: seedEmail, password: seedPassword });
  if (item.name === LOGOUT_NAME) setLogoutEvent(item);
}

function addSessionCookieHeader(request) {
  const path = request.url?.path?.join("/") ?? "";
  if (["api/health", "api/auth/sign-up/email", "api/auth/sign-in/email"].includes(path)) return;
  request.header ??= [];
  const cookieHeader = request.header.find((header) => header.key?.toLowerCase() === "cookie");
  if (cookieHeader) {
    cookieHeader.value = "{{sessionCookie}}";
    cookieHeader.disabled = false;
    return;
  }
  request.header.push({ key: "Cookie", value: "{{sessionCookie}}", type: "text" });
}

function addOriginHeader(request) {
  if (["GET", "HEAD"].includes(request.method)) return;
  request.header ??= [];
  if (request.header.some((header) => header.key?.toLowerCase() === "origin")) return;
  request.header.push({ key: "Origin", value: "{{authOrigin}}", type: "text" });
}

function setCredentialBody(item, credentials) {
  item.request.body = {
    mode: "raw",
    raw: JSON.stringify(credentials, null, 2),
    options: { raw: { language: "json" } },
  };
  item.event = [{ listen: "test", script: { type: "text/javascript", exec: saveSessionCookie } }];
}

function setLogoutEvent(item) {
  item.event = [
    {
      listen: "test",
      script: {
        type: "text/javascript",
        exec: [
          'if (pm.response.code >= 200 && pm.response.code < 300) pm.collectionVariables.unset("sessionCookie");',
        ],
      },
    },
  ];
}

walk(collection.item);
collection.variable ??= [];
for (const [key, value, description] of [
  ["authOrigin", "http://localhost:3000", "Origin sent with write requests."],
  [
    "sessionCookie",
    "",
    "Set automatically after Register or Login. You can also enter the full cookie name=value pair here.",
  ],
]) {
  const variable = collection.variable.find((entry) => entry.key === key);
  if (variable) {
    variable.value = value;
    variable.description = description;
  } else {
    collection.variable.push({ key, value, description });
  }
}

await writeFile(collectionPath, `${JSON.stringify(collection, null, 4)}\n`);

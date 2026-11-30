import { defineConfig, devices } from "@playwright/test";

const externalBaseURL = process.env.PLAYWRIGHT_BASE_URL;
const baseURL = externalBaseURL ?? "http://localhost:3015";

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./.next/playwright-results",
  reporter: "list",
  use: { baseURL },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: externalBaseURL
    ? undefined
    : {
        command: "pnpm dev --port 3015",
        url: `${baseURL}/assistant`,
        timeout: 120000,
        reuseExistingServer: !process.env.CI,
        env: { NEXT_PUBLIC_API_URL: "http://localhost:8787" },
      },
});

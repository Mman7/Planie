import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./.next/playwright-results",
  reporter: "list",
  use: { baseURL: "http://localhost:3015" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "pnpm dev --port 3015",
    url: "http://localhost:3015/assistant",
    timeout: 120000,
    reuseExistingServer: !process.env.CI,
    env: { NEXT_PUBLIC_API_URL: "http://localhost:8787" },
  },
});

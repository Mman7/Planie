import { expect, test } from "@playwright/test";

test("sign-in unlocks the form after a network failure", async ({ page }) => {
  await page.route("**/api/auth/sign-in/email", (route) => route.abort("failed"));
  await page.goto("/login");
  await page.getByLabel("Email").fill("fixture@example.test");
  await page.getByLabel("Password").fill("fixture-password");
  const signIn = page.getByRole("button", { name: "Sign in", exact: true });
  await signIn.click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Unable to reach Planie. Check your connection and try again.",
  );
  await expect(signIn).toBeEnabled();
  const retry = page.waitForRequest((request) => request.url().endsWith("/api/auth/sign-in/email"));
  await signIn.click();
  await retry;
});

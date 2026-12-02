import { resolveSessionNavigation } from "./navigation";

it("keeps pending and unavailable sessions out of protected routes", () => {
  expect(resolveSessionNavigation(undefined, true, false)).toBe("loading");
  expect(resolveSessionNavigation(undefined, false, true)).toBe("unavailable");
  expect(resolveSessionNavigation(null, false, false)).toBe("anonymous");
});

it("opens authenticated routes after successful server confirmation", () => {
  expect(resolveSessionNavigation({ user: { id: "fixture" } }, false, false)).toBe("authenticated");
});

export function resolveSessionNavigation(session: unknown, pending: boolean, error: boolean) {
  if (pending) {
    return "loading";
  }
  if (session) {
    return "authenticated";
  }
  return error ? "unavailable" : "anonymous";
}

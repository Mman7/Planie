function key(userId: string) {
  return `planie.last-project.${userId}`;
}

export function readLastProject(userId: string) {
  try {
    return window.localStorage.getItem(key(userId));
  } catch {
    return null;
  }
}

export function rememberLastProject(userId: string, projectId: string) {
  try {
    window.localStorage.setItem(key(userId), projectId);
  } catch {
    // Selection still works in memory if this browser blocks storage.
  }
}

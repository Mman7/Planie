export const queryKeys = {
  projectMembers: (projectId: string) => ["projects", projectId, "members"] as const,
  taskLabels: (projectId: string, taskId: string) =>
    ["projects", projectId, "tasks", taskId, "labels"] as const,
  taskTimeEntries: (projectId: string, taskId: string) =>
    ["projects", projectId, "tasks", taskId, "time-entries"] as const,
};

import { and, eq } from "drizzle-orm";
import { phases, taskDependencies, tasks, type Database } from "@repo/database";

import type { PhaseChange, ProjectDelta, TaskChange } from "./project-planning.types";

function phaseWrite(database: Database, { before, after }: PhaseChange) {
  if (!before) {
    return database.insert(phases).values(after);
  }
  return database
    .update(phases)
    .set(after)
    .where(and(eq(phases.id, before.id), eq(phases.projectId, before.projectId)));
}

function taskWrite(database: Database, { before, after }: TaskChange) {
  if (!after && before) {
    return database
      .delete(tasks)
      .where(and(eq(tasks.id, before.id), eq(tasks.projectId, before.projectId)));
  }
  if (!after) {
    throw new Error("Missing task changes");
  }
  if (!before) {
    return database.insert(tasks).values(after);
  }
  return database
    .update(tasks)
    .set(after)
    .where(and(eq(tasks.id, before.id), eq(tasks.projectId, before.projectId)));
}

function dependencyWrites(database: Database, { after, dependencies }: TaskChange) {
  if (!after || !dependencies) {
    return [];
  }
  const removal = database.delete(taskDependencies).where(eq(taskDependencies.taskId, after.id));
  if (!dependencies.length) {
    return [removal];
  }
  const additions = dependencies.map((dependsOnTaskId) => ({
    id: crypto.randomUUID(),
    taskId: after.id,
    dependsOnTaskId,
    createdAt: after.updatedAt,
  }));
  return [removal, database.insert(taskDependencies).values(additions)];
}

export function projectDeltaStatements(database: Database, delta: ProjectDelta) {
  return [
    ...delta.phases.map((change) => phaseWrite(database, change)),
    ...delta.tasks.map((change) => taskWrite(database, change)),
    ...delta.tasks.flatMap((change) => dependencyWrites(database, change)),
  ];
}

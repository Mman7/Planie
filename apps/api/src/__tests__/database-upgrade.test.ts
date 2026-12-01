import {
  assistantConversations,
  createDatabase,
  inboxItems,
  projects,
  taskDependencies,
  tasks,
  user,
} from "@repo/database";
import { expect, it } from "vitest";
import { claimInference } from "../modules/ai/ai-inference-limit";
import { createAssistantRepository } from "../modules/assistant/assistant.repository";
import { applyTestMigration, migrateTestDatabase } from "./d1-fixture";

it("upgrades migration 0014 while preserving existing planner data", async () => {
  const proxy = await migrateTestDatabase("0014_assistant_history.sql");
  try {
    const db = createDatabase(proxy.env.DB);
    const now = new Date();
    await db.batch([
      db.insert(user).values({
        id: "upgrade-user",
        email: "upgrade@example.test",
        name: "Upgrade fixture",
        emailVerified: true,
        createdAt: now,
        updatedAt: now,
      }),
      db.insert(projects).values({
        id: "upgrade-project",
        name: "Existing plan",
        ownerId: "upgrade-user",
        createdAt: now,
        updatedAt: now,
      }),
      db.insert(tasks).values([
        {
          id: "upgrade-first",
          title: "First",
          projectId: "upgrade-project",
          createdAt: now,
          updatedAt: now,
        },
        {
          id: "upgrade-second",
          title: "Second",
          projectId: "upgrade-project",
          createdAt: now,
          updatedAt: now,
        },
      ]),
      db.insert(taskDependencies).values({
        id: "upgrade-edge",
        taskId: "upgrade-second",
        dependsOnTaskId: "upgrade-first",
        createdAt: now,
      }),
    ]);
    await applyTestMigration(proxy.env.DB, "0015_audit_integrity.sql");
    await db.insert(inboxItems).values([
      {
        id: "historical-item",
        userId: "upgrade-user",
        projectId: "upgrade-project",
        taskId: "missing-task",
        kind: "ASSIGNMENT",
        text: "Preserved historical notification",
        createdAt: now,
        readAt: now,
      },
    ]);
    await applyTestMigration(proxy.env.DB, "0016_production_readiness.sql");
    await expect(db.select().from(inboxItems)).resolves.toEqual([
      expect.objectContaining({
        id: "historical-item",
        taskId: null,
        text: "Preserved historical notification",
        readAt: now,
      }),
    ]);
    await expect(db.select({ id: taskDependencies.id }).from(taskDependencies)).resolves.toEqual([
      { id: "upgrade-edge" },
    ]);
    await expect(db.select({ name: projects.name }).from(projects)).resolves.toEqual([
      { name: "Existing plan" },
    ]);
    await expect(claimInference(db, "upgrade-user")).resolves.toBe(0);
    await proxy.env.DB.prepare(
      "INSERT INTO assistant_conversations (id, user_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
    )
      .bind(
        "legacy-title",
        "upgrade-user",
        "Previous conversation title",
        now.getTime(),
        now.getTime(),
      )
      .run();
    await applyTestMigration(proxy.env.DB, "0017_assistant_history_access.sql");
    const repository = createAssistantRepository(db);
    await expect(
      repository.get({ id: "legacy-title", userId: "upgrade-user" }),
    ).resolves.toMatchObject({
      title: "Restricted conversation",
    });
    const [retained] = await db.select().from(assistantConversations);
    expect(retained).toMatchObject({
      title: "Previous conversation title",
      titleProjectScope: null,
    });
  } finally {
    await proxy.dispose();
  }
}, 20_000);

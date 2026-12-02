import {
  createDatabase,
  projects,
  taskDependencies,
  tasks,
  user,
  type Database,
} from "@repo/database";
import { eq } from "drizzle-orm";
import { Priority, ProjectStatus, TaskStatus } from "@repo/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrateTestDatabase } from "../../../__tests__/d1-fixture";
import { createMilestoneService } from "../milestone.service";
import { createCommentService } from "../comment.service";
import { createLabelService } from "../label.service";
import { createTimeEntryService } from "../time-entry.service";
import { createTemplateService } from "../../templates/template.service";
import { createProjectService } from "../../projects/project.service";
import { createPlanningService } from "../planning.service";
import { guardedWrites } from "../planning-write.repository";
import {
  acceptProjectInvitation,
  createCollaborationService,
} from "../../collaboration/collaboration.service";
import { createInboxService } from "../../inbox/inbox.service";
import { deletePersonalAccount } from "../../auth/account.repository";
import { loadProjectSnapshot, projectReplacementStatements } from "../project-snapshot.repository";

const OWNER = "planning-test-owner";
const OTHER = "planning-test-other";
let database: Database;
let dispose: (() => Promise<void>) | undefined;

beforeAll(async () => {
  const proxy = await migrateTestDatabase();
  dispose = () => proxy.dispose();
  database = createDatabase(proxy.env.DB);
  const now = new Date();
  await database.insert(user).values(
    [OWNER, OTHER].map((id) => ({
      id,
      name: id,
      email: id + "@example.test",
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    })),
  );
}, 30000);

afterAll(async () => {
  await dispose?.();
});

async function fixture() {
  const projectId = crypto.randomUUID();
  const now = new Date();
  await database.insert(projects).values({
    id: projectId,
    ownerId: OWNER,
    name: "Release planning",
    createdAt: now,
    updatedAt: now,
  });
  return { database, projectId };
}

async function insertTask({ projectId }: { projectId: string }) {
  const id = crypto.randomUUID();
  const now = new Date();
  await database
    .insert(tasks)
    .values({ id, projectId, title: "Plan release", createdAt: now, updatedAt: now });
  return id;
}

describe("project milestones", () => {
  it("supports manual completion and rejects cross-project and archived writes", async () => {
    const { database, projectId } = await fixture();
    const { projectId: anotherProjectId } = await fixture();
    const service = createMilestoneService(database, { projectId, userId: OWNER });
    const stranger = createMilestoneService(database, { projectId, userId: OTHER });
    const another = createMilestoneService(database, {
      projectId: anotherProjectId,
      userId: OWNER,
    });
    const input = { title: "Initial release", dueDate: "2026-12-20" };
    await expect(stranger.create(input)).rejects.toMatchObject({ code: "PROJECT_NOT_FOUND" });
    const item = await service.create(input);
    expect(item).toMatchObject({ ...input, status: "PENDING" });
    await expect(another.update(item.id, { title: "Foreign" })).rejects.toMatchObject({
      code: "MILESTONE_NOT_FOUND",
    });
    await expect(service.update(item.id, { status: "COMPLETED" })).resolves.toMatchObject({
      status: "COMPLETED",
    });
    await database
      .update(projects)
      .set({ status: ProjectStatus.Archived })
      .where(eq(projects.id, projectId));
    await expect(service.remove(item.id)).rejects.toMatchObject({ code: "PROJECT_ARCHIVED" });
    await expect(service.list()).resolves.toMatchObject([{ id: item.id, status: "COMPLETED" }]);
    await database
      .update(projects)
      .set({ status: ProjectStatus.Planning })
      .where(eq(projects.id, projectId));
    await expect(service.remove(item.id)).resolves.toEqual({ id: item.id });
    await expect(service.list()).resolves.toEqual([]);
  });
});

describe("task comments", () => {
  it("restricts edits and deletes to the author in the correct task", async () => {
    const fixtureData = await fixture();
    const { database, projectId } = fixtureData;
    const taskId = await insertTask(fixtureData);
    const otherTaskId = await insertTask(fixtureData);
    const scope = { userId: OWNER, projectId, taskId };
    const service = createCommentService(database, scope);
    const outsider = createCommentService(database, { ...scope, userId: OTHER });
    const sibling = createCommentService(database, { ...scope, taskId: otherTaskId });
    const { id } = await service.create("Ready for review");
    await expect(outsider.list()).rejects.toMatchObject({ code: "TASK_NOT_FOUND" });
    await expect(sibling.remove(id)).rejects.toMatchObject({ code: "COMMENT_NOT_FOUND" });
    await service.update(id, "Reviewed");
    await expect(service.list()).resolves.toMatchObject([
      { id, author: OWNER, content: "Reviewed" },
    ]);
    await expect(service.remove(id)).resolves.toEqual({ id });
  });
});

describe("task labels", () => {
  it("reuses labels across tasks and prevents cross-project assignment", async () => {
    const first = await fixture();
    const second = await fixture();
    const scope = { userId: OWNER, projectId: first.projectId };
    const one = createLabelService(first.database, scope, await insertTask(first));
    const two = createLabelService(first.database, scope, await insertTask(first));
    const foreign = createLabelService(
      second.database,
      { ...scope, projectId: second.projectId },
      await insertTask(second),
    );
    const label = await one.create({ name: "Design", color: "#123456" });
    await expect(foreign.setApplied(label.id, true)).rejects.toMatchObject({
      code: "LABEL_NOT_FOUND",
    });
    await expect(one.setApplied(label.id, true)).resolves.toMatchObject([
      { id: label.id, applied: true },
    ]);
    await expect(one.setApplied(label.id, true)).resolves.toHaveLength(1);
    await expect(two.list()).resolves.toMatchObject([{ id: label.id, applied: false }]);
    await expect(two.setApplied(label.id, true)).resolves.toMatchObject([{ applied: true }]);
    await expect(one.setApplied(label.id, false)).resolves.toMatchObject([{ applied: false }]);
    await expect(two.list()).resolves.toMatchObject([{ applied: true }]);
  });
});

describe("task time entries", () => {
  it("preserves previously recorded minutes and restricts entries to their task", async () => {
    const item = await fixture();
    const taskId = await insertTask(item);
    await database.update(tasks).set({ actualMinutes: 40 }).where(eq(tasks.id, taskId));
    const scope = { userId: OWNER, projectId: item.projectId, taskId };
    const service = createTimeEntryService(database, scope);
    const sibling = createTimeEntryService(database, { ...scope, taskId: await insertTask(item) });
    const entry = await service.create({ date: "2026-12-01", minutes: 20 });
    await expect(service.list()).resolves.toMatchObject({ totalMinutes: 60, entries: [entry] });
    await expect(sibling.remove(entry.id)).rejects.toMatchObject({ code: "TIME_ENTRY_NOT_FOUND" });
    await service.remove(entry.id);
    await expect(service.list()).resolves.toEqual({ totalMinutes: 40, entries: [] });
  });
});

describe("project templates", () => {
  it("copies dependencies into a clean project and keeps saved templates private", async () => {
    const source = await fixture();
    const first = await insertTask(source);
    const second = await insertTask(source);
    await database.insert(taskDependencies).values({
      id: crypto.randomUUID(),
      taskId: second,
      dependsOnTaskId: first,
      createdAt: new Date(),
    });
    await database
      .update(tasks)
      .set({
        assigneeId: OWNER,
        actualMinutes: 55,
        dueDate: "2026-12-03",
      })
      .where(eq(tasks.id, first));
    const owner = createTemplateService(database, OWNER);
    const stranger = createTemplateService(database, OTHER);
    const saved = await owner.save(source.projectId, "Private plan");
    await expect(stranger.use(saved.id)).rejects.toMatchObject({ code: "TEMPLATE_NOT_FOUND" });
    await expect(stranger.list()).resolves.toHaveLength(3);
    const copy = await owner.use(saved.id);
    const result = await loadProjectSnapshot(database, OWNER, copy.id);
    expect(result?.tasks).toHaveLength(2);
    expect(result?.tasks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ assigneeId: null, actualMinutes: null, dueDate: null }),
      ]),
    );
    expect(result?.dependencies).toHaveLength(1);
    expect(result?.dependencies[0]?.taskId).not.toBe(second);
    expect(result?.dependencies[0]?.dependsOnTaskId).not.toBe(first);
  });
});

describe("project archiving", () => {
  it("keeps the plan readable and restores its former status", async () => {
    const { projectId } = await fixture();
    const projectsService = createProjectService(database);
    const planning = createPlanningService(database);
    await projectsService.update(OWNER, projectId, { status: ProjectStatus.Active });
    const task = await planning.createTask(OWNER, projectId, { title: "Active task" });
    if (!task) throw new Error("Missing test task");
    const archived = await projectsService.update(OWNER, projectId, {
      status: ProjectStatus.Archived,
    });
    expect(archived).toMatchObject({
      status: ProjectStatus.Archived,
      archivedFromStatus: ProjectStatus.Active,
    });
    expect(archived.archivedAt).toBeInstanceOf(Date);
    await expect(planning.listTasks(OWNER, projectId)).resolves.toHaveLength(1);
    await expect(planning.deleteTask(OWNER, projectId, task.id)).rejects.toMatchObject({
      code: "PROJECT_ARCHIVED",
    });
    await expect(projectsService.delete(OWNER, projectId)).rejects.toMatchObject({
      code: "PROJECT_ARCHIVED",
    });
    await expect(
      projectsService.update(OWNER, projectId, { status: ProjectStatus.Active }),
    ).resolves.toMatchObject({
      status: ProjectStatus.Active,
      archivedAt: null,
      archivedFromStatus: null,
    });
    await expect(
      planning.updateTask(OWNER, projectId, task.id, { title: "Restored task" }),
    ).resolves.toMatchObject({ title: "Restored task" });
  });
});

describe("task reordering", () => {
  it("reorders and moves tasks atomically while keeping dates and status", async () => {
    const { projectId } = await fixture();
    const service = createPlanningService(database);
    const [from, to] = await Promise.all([
      service.createPhase(OWNER, projectId, { name: "From" }),
      service.createPhase(OWNER, projectId, { name: "To" }),
    ]);
    if (!from || !to) throw new Error("Missing fixture phases");
    const a = await service.createTask(OWNER, projectId, {
      phaseId: from.id,
      title: "A",
      dueDate: "2026-12-05",
    });
    const b = await service.createTask(OWNER, projectId, { phaseId: from.id, title: "B" });
    const c = await service.createTask(OWNER, projectId, { phaseId: to.id, title: "C" });
    if (!a || !b || !c) throw new Error("Missing fixture tasks");

    await service.reorderTasks(OWNER, projectId, {
      groups: [
        { phaseId: from.id, taskIds: [b.id] },
        { phaseId: to.id, taskIds: [c.id, a.id] },
      ],
    });
    const moved = await service.listTasks(OWNER, projectId);
    expect(moved.find((task) => task.id === a.id)).toMatchObject({
      phaseId: to.id,
      position: 1,
      dueDate: "2026-12-05",
      status: a.status,
    });
    expect(moved.find((task) => task.id === b.id)).toMatchObject({ phaseId: from.id, position: 0 });

    await service.reorderTasks(OWNER, projectId, {
      groups: [
        { phaseId: from.id, taskIds: [] },
        { phaseId: null, taskIds: [b.id] },
      ],
    });
    await expect(service.listTasks(OWNER, projectId)).resolves.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: b.id, phaseId: null })]),
    );
  });

  it("rejects duplicates, foreign tasks, and silent detachment without writing", async () => {
    const { projectId } = await fixture();
    const service = createPlanningService(database);
    const phase = await service.createPhase(OWNER, projectId, { name: "Only" });
    if (!phase) throw new Error("Missing fixture phase");
    const first = await service.createTask(OWNER, projectId, { phaseId: phase.id, title: "One" });
    const second = await service.createTask(OWNER, projectId, { phaseId: phase.id, title: "Two" });
    if (!first || !second) throw new Error("Missing fixture tasks");
    const foreign = await insertTask(await fixture());

    const rejected = [
      { groups: [{ phaseId: phase.id, taskIds: [first.id, first.id, second.id] }] },
      { groups: [{ phaseId: phase.id, taskIds: [first.id, foreign] }] },
      { groups: [{ phaseId: phase.id, taskIds: [first.id] }] },
      {
        groups: [
          { phaseId: phase.id, taskIds: [first.id] },
          { phaseId: phase.id, taskIds: [second.id] },
        ],
      },
    ];
    for (const input of rejected) {
      await expect(service.reorderTasks(OWNER, projectId, input)).rejects.toMatchObject({
        code: "INVALID_TASK_ORDER",
      });
    }
    await expect(service.listTasks(OWNER, projectId)).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: first.id, phaseId: phase.id }),
        expect.objectContaining({ id: second.id, phaseId: phase.id }),
      ]),
    );
  });
});

describe("planner integrity", () => {
  it("commits only one concurrent dependency and returns a planning conflict for the cycle", async () => {
    const source = await fixture();
    const [first, second] = await Promise.all([insertTask(source), insertTask(source)]);
    const { projectId } = source;
    const service = createPlanningService(database);
    const results = await Promise.allSettled([
      service.addDependency(OWNER, projectId, first, second),
      service.addDependency(OWNER, projectId, second, first),
    ]);
    const failure = results.find((result) => result.status === "rejected");
    const reason: unknown = failure?.reason;
    expect(reason).toMatchObject({ code: "CIRCULAR_DEPENDENCY" });
    expect(await service.listDependencies(OWNER, projectId)).toHaveLength(1);

    const outside = await insertTask(await fixture());
    await expect(
      database.insert(taskDependencies).values({
        id: crypto.randomUUID(),
        taskId: first,
        dependsOnTaskId: outside,
        createdAt: new Date(),
      }),
    ).rejects.toHaveProperty("cause.message", expect.stringContaining("task_dependency_scope"));
  });

  it("rejects a partial phase order and preserves the task when deleting its phase", async () => {
    const { projectId } = await fixture();
    const service = createPlanningService(database);
    const [first, second] = await Promise.all([
      service.createPhase(OWNER, projectId, { name: "First phase" }),
      service.createPhase(OWNER, projectId, { name: "Second phase" }),
    ]);
    if (!first || !second) throw new Error("Missing fixture phases");
    const task = await service.createTask(OWNER, projectId, {
      phaseId: first.id,
      title: "Existing task",
    });
    if (!task) throw new Error("Missing fixture task");
    await expect(service.reorderPhases(OWNER, projectId, [first.id])).rejects.toMatchObject({
      code: "INVALID_PHASE_ORDER",
    });
    await expect(
      service.reorderPhases(OWNER, projectId, [second.id, first.id]),
    ).resolves.toMatchObject([{ id: second.id }, { id: first.id }]);
    await service.deletePhase(OWNER, projectId, first.id);
    await expect(service.getTask(OWNER, projectId, task.id)).resolves.toMatchObject({
      phaseId: null,
    });
  });

  it("maintains completion timestamps across normal edits and full replacements", async () => {
    const source = await fixture();
    const { projectId } = source;
    const id = await insertTask(source);
    const service = createPlanningService(database);
    const firstCompletion = new Date("2026-11-29T00:00:00Z");
    await database
      .update(tasks)
      .set({ status: TaskStatus.Completed, completedAt: firstCompletion })
      .where(eq(tasks.id, id));
    await expect(
      service.updateTask(OWNER, projectId, id, { status: TaskStatus.Completed }),
    ).resolves.toMatchObject({ completedAt: firstCompletion });
    await expect(
      service.updateTask(OWNER, projectId, id, { status: TaskStatus.Cancelled }),
    ).resolves.toMatchObject({ completedAt: null });
    const [first, ...remaining] = projectReplacementStatements(database, {
      projectId,
      phaseIds: new Map(),
      taskIds: new Map(),
      replacement: {
        name: "Release planning",
        description: null,
        phases: [],
        tasks: [
          {
            id,
            ref: null,
            phaseId: null,
            phaseRef: null,
            title: "Plan release",
            description: null,
            priority: Priority.Medium,
            estimatedMinutes: null,
            startDate: null,
            dueDate: null,
            status: TaskStatus.Completed,
            dependencies: [],
          },
        ],
      },
    });
    if (!first) throw new Error("Missing project replacement");
    await database.batch([first, ...remaining]);
    const completed = await service.getTask(OWNER, projectId, id);
    expect(completed.status).toBe(TaskStatus.Completed);
    expect(completed.completedAt).toBeInstanceOf(Date);
  });
});

describe("project roles", () => {
  it("checks access again in the same transaction as a planning write", async () => {
    const source = await fixture();
    const taskId = await insertTask(source);
    const owner = createCollaborationService(database, {
      projectId: source.projectId,
      actorId: OWNER,
    });
    const invitation = await owner.invite("EDITOR");
    await acceptProjectInvitation(database, OTHER, invitation.token);
    await owner.update(OTHER, "VIEWER");
    const statement = database
      .update(tasks)
      .set({ title: "Blocked edit" })
      .where(eq(tasks.id, taskId));
    await expect(
      guardedWrites(database, { projectId: source.projectId, actorId: OTHER }, [statement]),
    ).rejects.toMatchObject({ code: "PROJECT_ACCESS_CHANGED" });
    await expect(
      createPlanningService(database).getTask(OWNER, source.projectId, taskId),
    ).resolves.toMatchObject({ title: "Plan release" });
  });

  it("enforces roles from invitation through ownership transfer", async () => {
    const { projectId } = await fixture();
    const owner = createCollaborationService(database, { projectId, actorId: OWNER });
    const member = createCollaborationService(database, { projectId, actorId: OTHER });
    const revoked = await owner.invite("EDITOR");
    await owner.revoke(revoked.token);
    await expect(acceptProjectInvitation(database, OTHER, revoked.token)).rejects.toMatchObject({
      code: "INVITATION_UNAVAILABLE",
    });
    const invite = await owner.invite("VIEWER");
    await expect(acceptProjectInvitation(database, OTHER, invite.token)).resolves.toEqual({
      projectId,
    });
    await expect(acceptProjectInvitation(database, OTHER, invite.token)).rejects.toMatchObject({
      code: "INVITATION_UNAVAILABLE",
    });
    const planning = createPlanningService(database);
    await expect(planning.listTasks(OTHER, projectId)).resolves.toEqual([]);
    await expect(
      planning.createTask(OTHER, projectId, { title: "Viewer edit" }),
    ).rejects.toMatchObject({
      code: "PROJECT_ACCESS_DENIED",
    });
    await expect(member.invite("EDITOR")).rejects.toMatchObject({ code: "PROJECT_ACCESS_DENIED" });
    await owner.update(OTHER, "EDITOR");
    await expect(
      planning.createTask(OTHER, projectId, { title: "Editor edit", assigneeId: OWNER }),
    ).resolves.toMatchObject({ title: "Editor edit" });
    await expect(owner.transfer(OTHER)).resolves.toEqual({ id: projectId });
    await expect(member.list()).resolves.toEqual([
      { id: OTHER, name: OTHER, role: "OWNER" },
      { id: OWNER, name: OWNER, role: "EDITOR" },
    ]);
    await expect(owner.invite("VIEWER")).rejects.toMatchObject({ code: "PROJECT_ACCESS_DENIED" });
  });
});

describe("in-app inbox and account deletion", () => {
  it("catches up on missed reminders and deduplicates repeated refreshes", async () => {
    const { projectId } = await fixture();
    await createPlanningService(database).createTask(OWNER, projectId, {
      title: "Reminder fixture",
      assigneeId: OWNER,
      dueDate: "2026-12-03",
    });
    const inbox = createInboxService(database, OWNER);
    const prefs = {
      timezone: "Asia/Kuala_Lumpur",
      since: "2026-11-30T00:00:00.000Z",
      dueDateRemindersEnabled: true,
      reminderDaysBefore: [0, 1],
      weeklySummaryEnabled: false,
      weeklySummaryDay: 0,
      weeklySummaryTime: "09:00",
    };
    const now = new Date("2026-12-04T00:00:00Z");
    await inbox.refresh(prefs, now);
    await inbox.refresh(prefs, now);
    const reminders = (await inbox.list()).filter(
      (item) => item.projectId === projectId && item.kind === "DUE_DATE",
    );
    expect(reminders).toHaveLength(2);
    const item = reminders[0];
    if (!item) throw new Error("Missing test reminder");
    await expect(createInboxService(database, OTHER).markRead(item.id)).rejects.toMatchObject({
      code: "INBOX_ITEM_NOT_FOUND",
    });
    await expect(inbox.markRead(item.id)).resolves.toEqual({ read: true });
    await expect(inbox.activity()).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ projectId, text: "Added task: Reminder fixture" }),
      ]),
    );
  });

  it("requires ownership transfer before deleting an account with shared projects", async () => {
    const userId = crypto.randomUUID();
    const now = new Date();
    await database.insert(user).values({
      id: userId,
      name: "Delete test",
      email: userId + "@example.test",
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    });
    const project = await createProjectService(database).create(userId, {
      name: "Shared deletion test",
    });
    if (!project) throw new Error("Missing test project");
    const collaboration = createCollaborationService(database, {
      projectId: project.id,
      actorId: userId,
    });
    await createPlanningService(database).createTask(userId, project.id, {
      title: "Keep this task",
      assigneeId: userId,
    });
    const invite = await collaboration.invite("EDITOR");
    await acceptProjectInvitation(database, OTHER, invite.token);
    await expect(deletePersonalAccount(database, userId)).resolves.toBeUndefined();
    await collaboration.transfer(OTHER);
    await expect(deletePersonalAccount(database, userId)).resolves.toEqual({ id: userId });
    await expect(createProjectService(database).findById(OTHER, project.id)).resolves.toMatchObject(
      {
        ownerId: OTHER,
        accessRole: "OWNER",
      },
    );
    await expect(
      createPlanningService(database).listTasks(OTHER, project.id),
    ).resolves.toMatchObject([{ title: "Keep this task", assigneeId: null }]);
  });
});

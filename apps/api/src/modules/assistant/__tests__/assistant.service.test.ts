import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PlatformProxy } from "wrangler";
import { migrateTestDatabase } from "../../../__tests__/d1-fixture";
import type { Bindings } from "../../../config/env";
import {
  assistantMessages,
  assistantTurnLeases,
  createDatabase,
  phases,
  projectAiProposals,
  projects,
  tasks,
  user,
} from "@repo/database";
import { and, eq, sql } from "drizzle-orm";
import { TaskStatus } from "@repo/shared";
import {
  AIProviderError,
  type AIProvider,
  type StructuredGenerationInput,
} from "../../ai/types/ai.types";
import { loadProjectSnapshot } from "../../planning/project-snapshot.repository";
import { createProjectAiService } from "../../ai/services/project-ai.service";
import {
  acceptProjectInvitation,
  createCollaborationService,
} from "../../collaboration/collaboration.service";
import { createAssistantRepository } from "../assistant.repository";
import { createAssistantService } from "../assistant.service";
import { conversationListSchema } from "../assistant.validation";

const PROVIDER_FAILURE = new AIProviderError("RATE_LIMITED");
const EMPTY_REPLY = { text: "I can help.", tool: "", arguments: "" };
const CONFIRM = { decision: "confirm" as const, acknowledgeDeletion: false };
const REJECT = { decision: "reject" as const, acknowledgeDeletion: false };
const OWNER = "assistant-test-owner";
const OTHER = "assistant-test-other";

let proxy: PlatformProxy<Pick<Bindings, "DB">>;
const disposers: (() => Promise<void>)[] = [];

beforeAll(async () => {
  proxy = await migrateTestDatabase();
  disposers.push(() => proxy.dispose());
  const now = new Date();
  await createDatabase(proxy.env.DB)
    .insert(user)
    .values(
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
  await Promise.all(disposers.map((dispose) => dispose()));
});

function provider(responses: unknown[], prompts: string[] = []): AIProvider {
  return {
    generateStructuredOutput<T>(input: StructuredGenerationInput<T>) {
      prompts.push(input.prompt);
      const result = responses.shift();
      if (result instanceof Error) {
        return Promise.reject(result);
      }
      input.onUsage?.({ totalTokens: 42 });
      return Promise.resolve(input.parse(result));
    },
  };
}

async function fixture(ai: AIProvider, linked = true) {
  const database = createDatabase(proxy.env.DB);
  const repository = createAssistantRepository(database);
  const projectId = crypto.randomUUID();
  const now = new Date();
  await database.insert(projects).values({
    id: projectId,
    ownerId: OWNER,
    name: "Release planning",
    createdAt: now,
    updatedAt: now,
  });
  const service = createAssistantService(
    repository,
    ai,
    loadProjectSnapshot.bind(undefined, database),
  );
  const row = await service.create(OWNER, {
    title: "Release chat",
    projectId: linked ? projectId : null,
  });
  return { database, repository, service, projectId, key: { userId: OWNER, id: row.id } };
}

function send(
  service: Awaited<ReturnType<typeof fixture>>["service"],
  key: { userId: string; id: string },
  content: string,
) {
  return service.send(key, { content, requestId: crypto.randomUUID(), timezone: "UTC" });
}

function tool(name: string, args: unknown) {
  return { text: "", tool: name, arguments: JSON.stringify(args) };
}

function proposed(operations: unknown[]) {
  return tool("propose_project_changes", { operations });
}

function task(title: string) {
  return { kind: "create_task", fields: { title } };
}

async function insertTask(
  { database, projectId }: Pick<Awaited<ReturnType<typeof fixture>>, "database" | "projectId">,
  status = TaskStatus.Todo,
) {
  const id = crypto.randomUUID();
  const now = new Date();
  await database
    .insert(tasks)
    .values({ id, projectId, title: "Authentication", status, createdAt: now, updatedAt: now });
  return id;
}

function requireProposal(key: { userId: string; id: string }, messageId?: string) {
  if (!messageId) {
    throw new Error("Missing test proposal");
  }
  return { ...key, proposalId: messageId };
}

async function grantEditor({
  database,
  projectId,
}: Pick<Awaited<ReturnType<typeof fixture>>, "database" | "projectId">) {
  const { token } = await createCollaborationService(database, {
    projectId,
    actorId: OWNER,
  }).invite("EDITOR");
  await acceptProjectInvitation(database, OTHER, token);
}

async function transformationFixture(asEditor = false) {
  const { database, projectId } = await fixture(provider([]));
  if (asEditor) await grantEditor({ database, projectId });
  const service = createProjectAiService(
    database,
    provider([
      {
        summary: "Add a review phase",
        ...(asEditor
          ? {
              intent: {
                operations: [
                  {
                    operation: "ADD_PHASE",
                    target: { entityType: "PHASE", ids: [] },
                    scope: "PROJECT_WIDE",
                    requestedChanges: ["Add a review phase"],
                    destructive: false,
                    explicitlyAuthorizedDeletions: [],
                  },
                  {
                    operation: "ADD",
                    target: { entityType: "MILESTONE", ids: [] },
                    scope: "PROJECT_WIDE",
                    requestedChanges: ["Add a release sign-off milestone"],
                    destructive: false,
                    explicitlyAuthorizedDeletions: [],
                  },
                ],
                requiresClarification: false,
              },
            }
          : {}),
        project: {
          name: "Release planning",
          description: null,
          phases: [
            {
              id: null,
              ref: "review",
              name: "Review",
              description: null,
              startDate: null,
              dueDate: null,
            },
          ],
          tasks: [],
          newMilestones: asEditor
            ? [{ title: "Release sign-off", description: null, dueDate: "2026-12-05" }]
            : undefined,
        },
      },
    ]),
  );
  const { proposalId } = await service.generate(
    asEditor ? OTHER : OWNER,
    projectId,
    { instruction: "Add a review phase" },
  );
  return { database, projectId, service, proposalId };
}

it("applies a milestone only after an editor confirms the transformation", async () => {
  const { database, projectId, service, proposalId } = await transformationFixture(true);
  expect((await loadProjectSnapshot(database, OWNER, projectId))?.milestones).toEqual([]);
  const result = await service.confirm(OTHER, projectId, proposalId);
  expect(result?.milestones).toMatchObject([
    { title: "Release sign-off", dueDate: "2026-12-05", status: "PENDING" },
  ]);
});

it("lets an editor confirm an Assistant proposal", async () => {
  const source = await fixture(provider([proposed([task("Editor task")])]));
  await grantEditor(source);
  const { database, projectId, service } = source;
  const conversation = await service.create(OTHER, { title: "Shared plan", projectId });
  const key = { userId: OTHER, id: conversation.id };
  try {
    const reply = await send(service, key, "Create the editor task");
    await service.decide(requireProposal(key, reply.id), CONFIRM);
    expect((await loadProjectSnapshot(database, OWNER, projectId))?.tasks).toMatchObject([
      { title: "Editor task" },
    ]);
  } finally {
    await service.remove(key);
  }
});

function afterNextBatch(
  database: Awaited<ReturnType<typeof fixture>>["database"],
  callback: () => Promise<void>,
) {
  const batch = database.batch.bind(database);
  vi.spyOn(database, "batch").mockImplementationOnce(async (statements) => {
    const result = await batch(statements);
    await callback();
    return result;
  });
}

describe("Project Transformation confirmation", () => {
  it("preserves a concurrent project edit after legacy snapshot validation reads the project", async () => {
    const { database, projectId, service, proposalId } = await transformationFixture();
    await database
      .update(projectAiProposals)
      .set({ projectRevision: null })
      .where(eq(projectAiProposals.id, proposalId));
    afterNextBatch(database, async () => {
      await database
        .update(projects)
        .set({ description: "Newer edit" })
        .where(eq(projects.id, projectId));
    });
    await expect(service.confirm(OWNER, projectId, proposalId)).rejects.toMatchObject({
      code: "STALE_PROPOSAL",
    });
    expect(await database.select().from(projects).where(eq(projects.id, projectId))).toMatchObject([
      { description: "Newer edit" },
    ]);
    expect(await database.select().from(phases).where(eq(phases.projectId, projectId))).toEqual([]);
    expect(
      await database.select().from(projectAiProposals).where(eq(projectAiProposals.id, proposalId)),
    ).toHaveLength(1);
  });

  it("leaves project data intact when rejection wins the race with confirmation", async () => {
    const { database, projectId, service, proposalId } = await transformationFixture();
    afterNextBatch(database, async () => {
      await service.reject(OWNER, projectId, proposalId);
    });
    await expect(service.confirm(OWNER, projectId, proposalId)).rejects.toMatchObject({
      code: "PROPOSAL_NOT_FOUND",
    });
    expect(await database.select().from(projects).where(eq(projects.id, projectId))).toMatchObject([
      { description: null },
    ]);
    expect(await database.select().from(phases).where(eq(phases.projectId, projectId))).toEqual([]);
  });

  it("refuses a proposal that expires after the service reads the project", async () => {
    const { database, projectId, service, proposalId } = await transformationFixture();
    afterNextBatch(database, async () => {
      await database
        .update(projectAiProposals)
        .set({ expiresAt: 0 })
        .where(eq(projectAiProposals.id, proposalId));
    });
    await expect(service.confirm(OWNER, projectId, proposalId)).rejects.toMatchObject({
      code: "PROPOSAL_EXPIRED",
    });
    expect(await database.select().from(projects).where(eq(projects.id, projectId))).toMatchObject([
      { description: null },
    ]);
    expect(await database.select().from(phases).where(eq(phases.projectId, projectId))).toEqual([]);
  });

  it("applies a matching legacy proposal at most once under concurrent confirmation", async () => {
    const { database, projectId, service, proposalId } = await transformationFixture();
    await database
      .update(projectAiProposals)
      .set({ projectRevision: null })
      .where(eq(projectAiProposals.id, proposalId));
    const attempts = await Promise.allSettled([
      service.confirm(OWNER, projectId, proposalId),
      service.confirm(OWNER, projectId, proposalId),
    ]);
    expect(attempts.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    const rejectedStatus = "rejected";
    const rejected = attempts.find(
      (attempt): attempt is PromiseRejectedResult => attempt.status === rejectedStatus,
    );
    const failure: unknown = rejected?.reason;
    expect(failure).toMatchObject({ code: "PROPOSAL_NOT_FOUND" });
    expect(
      await database.select().from(phases).where(eq(phases.projectId, projectId)),
    ).toHaveLength(1);
    await expect(service.confirm(OWNER, projectId, proposalId)).rejects.toMatchObject({
      code: "PROPOSAL_NOT_FOUND",
    });
  });
});

function pauseTurn(text: string) {
  let release: (() => void) | undefined;
  let notifyStarted: (() => void) | undefined;
  const started = new Promise<void>((resolve) => {
    notifyStarted = resolve;
  });
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const ai: AIProvider = {
    async generateStructuredOutput<T>(input: StructuredGenerationInput<T>) {
      notifyStarted?.();
      await gate;
      return input.parse({ ...EMPTY_REPLY, text });
    },
  };
  return {
    ai,
    started,
    release: () => {
      release?.();
    },
  };
}

describe("Assistant turn leases", () => {
  it("uses the original user message as the history cutoff during recovery", async () => {
    const prompts: string[] = [];
    const { database, key, service } = await fixture(provider([EMPTY_REPLY], prompts), false);
    const original = {
      id: crypto.randomUUID(),
      conversationId: key.id,
      requestId: crypto.randomUUID(),
      role: "USER" as const,
      messageType: "TEXT" as const,
      content: "Original question",
      metadata: { projectId: null, turnOptions: { timezone: "UTC" } },
      createdAt: new Date(1_000),
    };
    await database.insert(assistantMessages).values(original);
    await database.insert(assistantMessages).values({
      ...original,
      id: crypto.randomUUID(),
      requestId: crypto.randomUUID(),
      content: "Later question must not leak into the recovery",
      createdAt: original.createdAt,
    });
    await service.send(key, { requestId: original.requestId, content: original.content });
    expect(prompts[0]).toContain("Original question");
    expect(prompts[0]).not.toContain("Later question must not leak into the recovery");
  });

  it("lets one retry take over, keeps the original message, and fences out a late reply", async () => {
    const first = pauseTurn("Old reply");
    const replacement = pauseTurn("Recovered reply");
    const { database, repository, key, service } = await fixture(first.ai, false);
    const recovery = createAssistantService(
      repository,
      replacement.ai,
      loadProjectSnapshot.bind(undefined, database),
    );
    const input = { content: "Original request", requestId: crypto.randomUUID() };
    const firstResult = Promise.allSettled([service.send(key, input)]);
    try {
      await first.started;
      await expect(recovery.send(key, input)).rejects.toMatchObject({ code: "MESSAGE_PENDING" });
      const [original] = await service.history(key);
      if (!original) throw new Error("Missing user message");
      await database
        .update(assistantTurnLeases)
        .set({ expiresAt: 0 })
        .where(eq(assistantTurnLeases.messageId, original.id));
      const retry = { ...input, content: "Different retry body" };
      const retries = [recovery.send(key, retry), recovery.send(key, retry)];
      const recoveredResults = Promise.allSettled(retries);
      await replacement.started;
      try {
        await expect(Promise.race(retries)).rejects.toMatchObject({ code: "MESSAGE_PENDING" });
        first.release();
        const [late] = await firstResult;
        expect(late).toMatchObject({ status: "rejected", reason: { code: "MESSAGE_PENDING" } });
        expect(await service.history(key)).toEqual([original]);
      } finally {
        replacement.release();
      }
      const outcomes = await recoveredResults;
      expect(outcomes.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
      const complete = await recovery.send(key, input);
      expect(complete.content).toBe("Recovered reply");
      expect(await service.history(key)).toEqual([original, complete]);
    } finally {
      first.release();
      replacement.release();
    }
  });

  it("retains legacy requests of unknown scope without replaying or displaying them", async () => {
    const prompts: string[] = [];
    const { database, key, service } = await fixture(provider([EMPTY_REPLY], prompts));
    const original = {
      id: crypto.randomUUID(),
      conversationId: key.id,
      requestId: crypto.randomUUID(),
      role: "USER" as const,
      messageType: "TEXT" as const,
      content: "Saved legacy request",
      metadata: null,
      createdAt: new Date(0),
    };
    await database.insert(assistantMessages).values(original);
    await expect(
      service.send(key, {
        requestId: original.requestId,
        content: "Modified retry",
      }),
    ).rejects.toMatchObject({ code: "MESSAGE_PENDING" });
    expect(prompts).toEqual([]);
    expect(await service.history(key)).toEqual([]);
    expect(
      await database.select().from(assistantMessages).where(eq(assistantMessages.id, original.id)),
    ).toEqual([original]);
  });
});

describe("Assistant conversations", () => {
  it("restricts retained messages, tools and titles after a member loses project access", async () => {
    const prompts: string[] = [];
    const { database, service, projectId, repository } = await fixture(
      provider(
        [
          tool("get_project_overview", {}),
          { ...EMPTY_REPLY, text: "Confidential context" },
          EMPTY_REPLY,
        ],
        prompts,
      ),
    );
    await grantEditor({ database, projectId });
    const conversation = await service.create(OTHER, { title: "Confidential title", projectId });
    const key = { userId: OTHER, id: conversation.id };
    const original = { content: "Confidential question", requestId: crypto.randomUUID() };
    await service.send(key, original);
    expect(await service.history(key)).toHaveLength(2);
    await service.update(key, { projectId: null });
    await createCollaborationService(database, { projectId, actorId: OWNER }).remove(OTHER);

    expect((await service.get(key)).title).toBe("Restricted conversation");
    expect(await service.list(OTHER, conversationListSchema.parse({ q: "Confidential" }))).toEqual({
      items: [],
      nextCursor: null,
    });
    expect(await service.history(key)).toEqual([]);
    await expect(service.send(key, original)).rejects.toMatchObject({ code: "MESSAGE_PENDING" });
    const rows = await database
      .select()
      .from(assistantMessages)
      .where(eq(assistantMessages.conversationId, key.id));
    expect(rows).toHaveLength(2);
    expect(await repository.toolCalls(rows.map(({ id }) => id))).toHaveLength(1);
    await send(service, key, "A personal follow-up");
    expect(prompts).toHaveLength(3);
    expect(prompts[2]).not.toContain("Confidential");
    expect(await service.history(key)).toHaveLength(2);
    await service.remove(key);
  });

  it("keeps project-specific history out of a later project's prompt", async () => {
    const prompts: string[] = [];
    const { database, key, service, projectId } = await fixture(
      provider(
        [{ ...EMPTY_REPLY, text: "Release planning answer with private details" }, EMPTY_REPLY],
        prompts,
      ),
    );
    const secondProjectId = crypto.randomUUID();
    const now = new Date();
    await database.insert(projects).values({
      id: secondProjectId,
      ownerId: OWNER,
      name: "Mobile launch",
      createdAt: now,
      updatedAt: now,
    });
    await send(service, key, "Only discuss the release planning project");
    await database.insert(assistantMessages).values({
      id: crypto.randomUUID(),
      conversationId: key.id,
      requestId: crypto.randomUUID(),
      role: "ASSISTANT",
      messageType: "TEXT",
      content: "Legacy project details with unknown scope",
      metadata: null,
      createdAt: new Date(0),
    });
    await service.update(key, { projectId: secondProjectId });
    await send(service, key, "Summarize the mobile launch project");
    expect(prompts[1]).not.toContain("Only discuss the release planning project");
    expect(prompts[1]).not.toContain("Release planning answer with private details");
    expect(prompts[1]).not.toContain("Legacy project details with unknown scope");
    expect(prompts[1]).toContain("Summarize the mobile launch project");
    expect(projectId).not.toBe(secondProjectId);
  });

  it("creates, lists, renames, isolates and cascades conversation history without removing a project", async () => {
    const { database, projectId, key, service } = await fixture(provider([EMPTY_REPLY]));
    expect((await service.get(key)).projectId).toBe(projectId);
    expect(await service.list(OTHER, conversationListSchema.parse({}))).toEqual({
      items: [],
      nextCursor: null,
    });
    const foreign = { ...key, userId: OTHER };
    await expect(service.create(OTHER, { title: "Foreign", projectId })).rejects.toMatchObject({
      status: 404,
    });
    await expect(service.history(foreign)).rejects.toMatchObject({ status: 404 });
    await expect(service.update(foreign, { title: "Foreign" })).rejects.toMatchObject({
      status: 404,
    });
    await expect(service.remove(foreign)).rejects.toMatchObject({ status: 404 });
    await expect(send(service, foreign, "Read the project")).rejects.toMatchObject({ status: 404 });
    expect((await service.update(key, { title: "Renamed" })).title).toBe("Renamed");
    await send(service, key, "Summarize the plan");
    expect(await service.history(key)).toHaveLength(2);
    await service.remove(key);
    await expect(service.get(key)).rejects.toMatchObject({ status: 404 });
    expect(await database.select().from(projects).where(eq(projects.id, projectId))).toHaveLength(
      1,
    );
  });

  it("preserves follow-up context, token usage, and idempotency without a project", async () => {
    const prompts: string[] = [];
    const { service, key } = await fixture(provider([EMPTY_REPLY, EMPTY_REPLY], prompts), false);
    const first = { content: "Plan a launch", requestId: crypto.randomUUID() };
    const reply = await service.send(key, first);
    expect(await service.send(key, first)).toEqual(reply);
    await send(service, key, "What comes next?");
    expect(prompts).toHaveLength(2);
    expect(prompts[1]).toContain("Plan a launch");
    expect(prompts[1]).toContain('"project":null');
    expect(reply.metadata).toMatchObject({ usage: [{ totalTokens: 42 }] });
  });

  it("returns older messages with an owned cursor and stable ordering", async () => {
    const { database, service, key, projectId } = await fixture(provider([]));
    const createdAt = new Date();
    const rows = Array.from({ length: 54 }, (_, index) => ({
      id: "history-" + key.id + "-" + String(index).padStart(2, "0"),
      conversationId: key.id,
      requestId: crypto.randomUUID(),
      role: "USER" as const,
      messageType: "TEXT" as const,
      content: String(index),
      metadata: { projectId },
      createdAt,
    }));
    for (let offset = 0; offset < rows.length; offset += 10) {
      await database.insert(assistantMessages).values(rows.slice(offset, offset + 10));
    }
    const newest = await service.history(key);
    const cursor = newest[0]?.id;
    expect(newest).toHaveLength(50);
    expect((await service.history(key, cursor)).map(({ content }) => content)).toEqual([
      "0",
      "1",
      "2",
      "3",
    ]);
    const unrelated = await fixture(provider([]));
    expect(await unrelated.service.history(unrelated.key, cursor)).toEqual([]);
  });

  it("records a safe provider failure and permits retry with a new request", async () => {
    const { service, key } = await fixture(provider([PROVIDER_FAILURE, EMPTY_REPLY]));
    await expect(send(service, key, "Hello")).rejects.toMatchObject({ status: 429 });
    expect(await service.history(key)).toContainEqual(
      expect.objectContaining({ messageType: "ERROR" }),
    );
    expect(await send(service, key, "Hello")).toMatchObject({ role: "ASSISTANT" });
  });

  it("finds literal title and message matches case-insensitively with an isolated cursor", async () => {
    const { database, service, key } = await fixture(provider([EMPTY_REPLY]), false);
    const titled = await service.create(OWNER, { title: "Needle %_", projectId: null });
    await service.create(OTHER, { title: "Needle %_", projectId: null });
    await send(service, key, "Message mentions NEEDLE %_");
    await database.run(
      // Give both owned results the same activity timestamp to exercise the ID tie-breaker.
      sql`UPDATE assistant_conversations SET updated_at = 1 WHERE id IN (${key.id}, ${titled.id})`,
    );
    const query = { q: "needle %_", limit: "1" };
    const first = await service.list(OWNER, conversationListSchema.parse(query));
    const second = await service.list(
      OWNER,
      conversationListSchema.parse({ ...query, before: first.nextCursor }),
    );
    expect([...first.items, ...second.items]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: titled.id, matchedInMessage: false }),
        expect.objectContaining({ id: key.id, matchedInMessage: true }),
      ]),
    );
    expect(first.items).toHaveLength(1);
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    expect(conversationListSchema.safeParse({ before: "invalid" }).success).toBe(false);
  });
});

async function seedLongHistory(
  { database, key }: Awaited<ReturnType<typeof fixture>>,
  count: number,
  start = 0,
) {
  for (let offset = 0; offset < count; offset += 10) {
    await database.insert(assistantMessages).values(
      Array.from({ length: Math.min(10, count - offset) }, (_, index) => ({
        id: crypto.randomUUID(),
        conversationId: key.id,
        requestId: crypto.randomUUID(),
        role: "USER" as const,
        messageType: "TEXT" as const,
        content: `Source message #${String(start + offset + index)}.`,
        metadata: { projectId: null },
        createdAt: new Date(start + offset + index),
      })),
    );
  }
}

describe("Assistant rolling summary", () => {
  it("persists a scoped summary, reuses it, then updates it while retaining original messages", async () => {
    const prompts: string[] = [];
    const env = await fixture(
      provider(
        [
          { summary: "Earlier decision: prioritize authentication." },
          EMPTY_REPLY,
          EMPTY_REPLY,
          { summary: "Updated decision: include both authentication and invitations." },
          EMPTY_REPLY,
          EMPTY_REPLY,
        ],
        prompts,
      ),
      false,
    );
    const { database, key, projectId, repository, service } = env;
    await seedLongHistory(env, 32);
    await send(service, key, "What did we decide?");
    await send(service, key, "What is the next step?");
    expect(prompts[0]).toContain("Source message #0.");
    expect(prompts[1]).toContain('"historySummary":"Earlier decision: prioritize authentication."');
    expect(prompts[1]).toContain("Source message #31.");
    expect(prompts[1]).not.toContain("Source message #0.");
    expect(prompts[2]).toContain('"historySummary":"Earlier decision: prioritize authentication."');
    expect(await repository.summary(key.id, "")).toMatchObject({
      content: "Earlier decision: prioritize authentication.",
    });
    expect((await service.history(key))[0]?.content).toBe("Source message #0.");

    await seedLongHistory(env, 16, 32);
    await send(service, key, "What did we decide eventually?");
    expect(prompts[3]).toContain('"previous":"Earlier decision: prioritize authentication."');
    expect(prompts[4]).toContain(
      '"historySummary":"Updated decision: include both authentication and invitations."',
    );
    expect(await repository.summary(key.id, "")).toMatchObject({
      content: "Updated decision: include both authentication and invitations.",
    });

    await service.update(key, { projectId });
    await send(service, key, "What is this project about?");
    expect(prompts[5]).not.toContain("decision:");
    await service.remove(key);
    expect(await repository.summary(key.id, "")).toBeUndefined();
    expect(
      await database
        .select()
        .from(assistantMessages)
        .where(eq(assistantMessages.conversationId, key.id)),
    ).toEqual([]);
  });

  it("answers with recent context when the summary request fails", async () => {
    const prompts: string[] = [];
    const env = await fixture(provider([PROVIDER_FAILURE, EMPTY_REPLY], prompts), false);
    await seedLongHistory(env, 32);
    await expect(send(env.service, env.key, "Continue the plan")).resolves.toMatchObject({
      role: "ASSISTANT",
    });
    expect(prompts[1]).toContain("Source message #31.");
    expect(prompts[1]).not.toContain("historySummary");
  });
});

describe("Assistant project tools", () => {
  it("preserves multiple tool calls and complete results through a provider failure", async () => {
    const prompts: string[] = [];
    const env = await fixture(
      provider(
        [
          tool("get_project_tasks", { offset: 0 }),
          tool("get_project_progress", {}),
          PROVIDER_FAILURE,
          EMPTY_REPLY,
        ],
        prompts,
      ),
    );
    const { key, service, repository } = env;
    const projectTask = await insertTask(env);
    const input = { requestId: crypto.randomUUID(), content: "Retrieve the task and its progress" };
    await expect(service.send(key, input)).rejects.toMatchObject({ status: 429 });
    expect(await service.send(key, input)).toMatchObject({ messageType: "ERROR" });
    const messages = await service.history(key);
    const original = messages.find(({ role }) => role === "USER");
    expect(original).toMatchObject({
      toolCalls: [
        {
          name: "get_project_tasks",
          arguments: '{"offset":0}',
          result: { ok: true, data: { items: [{ id: projectTask, title: "Authentication" }] } },
        },
        { name: "get_project_progress", arguments: "{}", result: { ok: true, data: { total: 1 } } },
      ],
    });
    await expect(service.history({ ...key, userId: OTHER })).rejects.toMatchObject({ status: 404 });
    await send(service, key, "What was the task?");
    expect(prompts[3]).toContain('"recentToolResults":[');
    expect(prompts[3]).toContain(projectTask);
    await service.remove(key);
    expect(await repository.toolCalls([original?.id ?? ""])).toEqual([]);
  });
  it("uses bounded context and the existing progress rules", async () => {
    const prompts: string[] = [];
    const { database, projectId, service, key } = await fixture(
      provider([tool("get_project_progress", {}), EMPTY_REPLY], prompts),
    );
    const now = new Date();
    const sample = Array.from({ length: 34 }, (_, index) => ({
      id: crypto.randomUUID(),
      projectId,
      title: "Sample " + String(index),
      status: TaskStatus.Todo,
      createdAt: now,
      updatedAt: now,
    }));
    await database.batch(
      sample.map((row) => database.insert(tasks).values(row)) as unknown as Parameters<
        typeof database.batch
      >[0],
    );
    await insertTask({ database, projectId }, TaskStatus.Cancelled);
    await insertTask({ database, projectId }, TaskStatus.Completed);
    const response = await send(service, key, "How much progress?");
    expect(response.metadata).toMatchObject({
      events: [{ name: "get_project_progress", ok: true }],
      metrics: { total: 36, completed: 1, cancelled: 1, incomplete: 34, progress: 3 },
    });
    expect(prompts[0]?.match(/"title":"Sample /g)?.length).toBeLessThanOrEqual(12);
  });

  it("handles invalid arguments, missing project context, and loops", async () => {
    const request = tool("get_task_details", { userId: OTHER, id: "absent" });
    const linked = await fixture(provider([request, EMPTY_REPLY]));
    const reply = await send(linked.service, linked.key, "Read task");
    expect(reply.metadata).toMatchObject({ events: [{ name: "get_task_details", ok: false }] });
    const unlinked = await fixture(provider([request, request, request, request]), false);
    await expect(send(unlinked.service, unlinked.key, "Read task")).rejects.toMatchObject({
      code: "TOOL_LIMIT",
    });
  });

  it("does not resolve a foreign task ID through a valid read-tool call", async () => {
    const prompts: string[] = [];
    const foreignTask = crypto.randomUUID();
    const env = await fixture(
      provider([tool("get_task_details", { id: foreignTask }), EMPTY_REPLY], prompts),
    );
    const foreignProject = crypto.randomUUID();
    const now = new Date();
    await env.database.batch([
      env.database.insert(projects).values({
        id: foreignProject,
        ownerId: OTHER,
        name: "Private project fixture",
        createdAt: now,
        updatedAt: now,
      }),
      env.database.insert(tasks).values({
        id: foreignTask,
        projectId: foreignProject,
        title: "Private task fixture",
        createdAt: now,
        updatedAt: now,
      }),
    ]);
    await send(env.service, env.key, `Look up task ${foreignTask}`);
    expect(prompts[1]).toContain("Task not found in this project.");
    expect(prompts.join()).not.toContain("Private task fixture");
    expect(prompts.join()).not.toContain("Private project fixture");
  });
});

describe("Assistant project changes", () => {
  it("previews undated tasks, confirms once, and stores the result", async () => {
    const env = await fixture(provider([proposed([task("Draft release notes")])]));
    const { database, projectId, service, key } = env;
    const reply = await send(service, key, "Create a task for release notes");
    const filter = eq(tasks.projectId, projectId);
    expect(reply.messageType).toBe("ACTION_PROPOSAL");
    expect(await database.select().from(tasks).where(filter)).toHaveLength(0);
    const proposalKey = requireProposal(key, reply.id);
    const [receipt, duplicate] = await Promise.all([
      service.decide(proposalKey, CONFIRM),
      service.decide(proposalKey, CONFIRM),
    ]);
    expect(duplicate.id).toBe(receipt.id);
    expect(await database.select().from(tasks).where(filter)).toMatchObject([
      { title: "Draft release notes", dueDate: null },
    ]);
    await expect(service.decide(proposalKey, REJECT)).rejects.toMatchObject({
      code: "PROPOSAL_RESOLVED",
    });
  });

  it("rejects proposals and refuses stale or expired proposals", async () => {
    const plan = proposed([task("Draft release notes")]);
    const env = await fixture(provider([plan, plan, plan]));
    const { database, projectId, service, key } = env;
    const dismissed = await send(service, key, "Create a task");
    const rejected = await service.decide(requireProposal(key, dismissed.id), REJECT);
    expect(rejected.metadata).toMatchObject({ decision: "reject" });
    const stale = await send(service, key, "Create a task");
    await insertTask(env);
    await expect(service.decide(requireProposal(key, stale.id), CONFIRM)).rejects.toMatchObject({
      code: "STALE_PROPOSAL",
    });
    const expired = await send(service, key, "Create a task");
    await proxy.env.DB.prepare(
      "UPDATE assistant_messages SET metadata = json_set(metadata, '$.expiresAt', 1) WHERE id = ?",
    )
      .bind(expired.id)
      .run();
    await expect(service.decide(requireProposal(key, expired.id), CONFIRM)).rejects.toMatchObject({
      code: "PROPOSAL_EXPIRED",
    });
    expect(await database.select().from(tasks).where(eq(tasks.projectId, projectId))).toHaveLength(
      1,
    );
  });

  it("rolls back confirmation when the proposal expires after the service precheck", async () => {
    const { database, projectId, repository, service, key } = await fixture(
      provider([proposed([task("Draft release notes")])]),
    );
    const proposal = await send(service, key, "Create a task");
    const decide = repository.decide.bind(repository);
    vi.spyOn(repository, "decide").mockImplementationOnce(async (receipt, delta) => {
      await proxy.env.DB.prepare(
        "UPDATE assistant_messages SET metadata = json_set(metadata, '$.expiresAt', 1) WHERE id = ?",
      )
        .bind(proposal.id)
        .run();
      await decide(receipt, delta);
    });
    await expect(service.decide(requireProposal(key, proposal.id), CONFIRM)).rejects.toMatchObject({
      code: "PROPOSAL_EXPIRED",
    });
    expect(await database.select().from(tasks).where(eq(tasks.projectId, projectId))).toEqual([]);
    expect(await repository.message(key, "decision:" + proposal.id)).toBeUndefined();
  });

  it("requires acknowledgment before deleting completed work", async () => {
    const responses: unknown[] = [];
    const env = await fixture(provider(responses));
    const id = await insertTask(env, TaskStatus.Completed);
    responses.push(proposed([{ kind: "delete_task", id }]));
    const proposal = await send(env.service, env.key, "Delete the completed authentication task");
    expect(proposal.metadata).toMatchObject({ changes: [{ completed: true }] });
    const key = requireProposal(env.key, proposal.id);
    await expect(env.service.decide(key, CONFIRM)).rejects.toMatchObject({
      code: "DELETION_CONFIRMATION_REQUIRED",
    });
    await env.service.decide(key, { ...CONFIRM, acknowledgeDeletion: true });
    expect(await env.database.select().from(tasks).where(eq(tasks.id, id))).toHaveLength(0);
  });

  it("uses the scheduling engine and rolls back the receipt and all changes when a write fails", async () => {
    const plan = proposed([
      task("Before failure"),
      {
        kind: "create_task",
        fields: {
          title: "Scheduled task",
          startDate: "2026-11-27",
          estimatedMinutes: 600,
          calculateDueDate: true,
        },
      },
    ]);
    const { database, projectId, repository, service, key } = await fixture(provider([plan]));
    const proposal = await send(service, key, "Schedule both tasks");
    expect(proposal.metadata).toMatchObject({
      changes: [{}, { fields: { dueDate: "2026-11-30" } }],
    });
    const proposalKey = requireProposal(key, proposal.id);
    await proxy.env.DB.prepare(
      "CREATE TRIGGER test_rollback BEFORE INSERT ON tasks WHEN NEW.title = 'Scheduled task' BEGIN SELECT RAISE(ABORT, 'test rollback'); END",
    ).run();
    try {
      await expect(service.decide(proposalKey, CONFIRM)).rejects.toThrow();
      expect(await repository.message(key, "decision:" + proposalKey.proposalId)).toBeUndefined();
      expect(
        await database.select().from(tasks).where(eq(tasks.projectId, projectId)),
      ).toHaveLength(0);
    } finally {
      await proxy.env.DB.prepare("DROP TRIGGER test_rollback").run();
    }
    await service.decide(proposalKey, CONFIRM);
    const scheduled = await database
      .select()
      .from(tasks)
      .where(and(eq(tasks.projectId, projectId), eq(tasks.title, "Scheduled task")));
    expect(scheduled).toMatchObject([{ startDate: "2026-11-27", dueDate: "2026-11-30" }]);
  });

  it("schedules after a prerequisite while leaving phase dates independent", async () => {
    const responses: unknown[] = [];
    const env = await fixture(provider(responses));
    const prerequisite = await insertTask(env);
    await env.database
      .update(tasks)
      .set({ startDate: "2026-11-26", dueDate: "2026-11-30" })
      .where(eq(tasks.id, prerequisite));
    responses.push(
      proposed([
        {
          kind: "create_phase",
          fields: { name: "Review", startDate: "2026-11-26", dueDate: "2026-11-27" },
        },
        {
          kind: "create_task",
          fields: {
            title: "Resolve dependencies",
            startDate: "2026-11-27",
            estimatedMinutes: 600,
            dependencies: [prerequisite],
            calculateDueDate: true,
          },
        },
      ]),
    );
    const reply = await send(env.service, env.key, "Schedule this work after its prerequisite");
    expect(reply.metadata).toMatchObject({
      changes: [
        { fields: { startDate: "2026-11-26", endDate: "2026-11-27" } },
        { fields: { startDate: "2026-11-30", dueDate: "2026-12-01" } },
      ],
    });
    await env.service.decide(requireProposal(env.key, reply.id), CONFIRM);
  });

  it("rejects circular dependencies and foreign task references", async () => {
    const responses: unknown[] = [];
    const env = await fixture(provider(responses));
    const [a, b] = await Promise.all([insertTask(env), insertTask(env)]);
    responses.push(
      proposed([
        { kind: "update_task", id: a, fields: { dependencies: [b] } },
        { kind: "update_task", id: b, fields: { dependencies: [a] } },
      ]),
      proposed([{ kind: "update_task", id: a, fields: { dependencies: ["foreign-task"] } }]),
    );
    await expect(send(env.service, env.key, "Connect these tasks")).rejects.toMatchObject({
      code: "CIRCULAR_DEPENDENCY",
    });
    await expect(send(env.service, env.key, "Add a prerequisite")).rejects.toMatchObject({
      code: "INVALID_DEPENDENCY",
    });
  });
});

import type {
  RecommendedPromptId,
  TransformationIntent,
  TransformedProject,
} from "../schemas/project-ai.schema";
import type { AIProjectContext } from "./project-context.service";
import type { OperationPolicy } from "./project-ai.behavior";
import type { createProjectAiRepository } from "../repositories/project-ai.repository";

const PROPOSAL_TTL_MS = 15 * 60 * 1000;
function updatedTask(
  task: TransformedProject["tasks"][number],
  original: AIProjectContext["tasks"][number],
) {
  const fields = [
    ["title", task.title, original.title],
    ["description", task.description, original.description],
    ["priority", task.priority, original.priority],
    ["status", task.status, original.status],
    ["estimatedMinutes", task.estimatedMinutes, original.estimatedMinutes],
    ["phaseId", task.phaseId, original.phaseId],
    ["startDate", task.startDate, original.startDate],
    ["dueDate", task.dueDate, original.dueDate],
    ["dependencies", task.dependencies, original.dependencies],
  ]
    .filter(([, next, previous]) => JSON.stringify(next) !== JSON.stringify(previous))
    .map(([field]) => field);
  return fields.length ? { type: "task", id: task.id, title: task.title, fields } : undefined;
}

function changeSummary(original: AIProjectContext, proposal: TransformedProject) {
  const oldTasks = new Map(original.tasks.map((task) => [task.id, task]));
  const oldPhases = new Map(original.phases.map((phase) => [phase.id, phase]));
  const added = [
    ...proposal.phases
      .filter((phase) => phase.id === null)
      .map((phase) => ({ type: "phase", name: phase.name })),
    ...proposal.tasks
      .filter((task) => task.id === null)
      .map((task) => ({ type: "task", title: task.title })),
    ...(proposal.newMilestones ?? []).map((item) => ({
      type: "milestone",
      title: `${item.title} (due ${item.dueDate})`,
    })),
  ];
  const updated = proposal.tasks.flatMap((task) => {
    if (!task.id) return [];
    const old = oldTasks.get(task.id);
    if (!old) return [];
    const change = updatedTask(task, old);
    if (!change) return [];
    return [change];
  });
  for (const phase of proposal.phases) {
    if (!phase.id) continue;
    const old = oldPhases.get(phase.id);
    if (!old) continue;
    const fields: string[] = [];
    if (phase.name !== old.name) fields.push("name");
    if (phase.description !== old.description) fields.push("description");
    if (fields.length) updated.push({ type: "phase", id: phase.id, title: phase.name, fields });
  }
  const oldIds = new Set([...oldPhases.keys(), ...oldTasks.keys()]);
  const nextIds = new Set([...entityIds(proposal.phases), ...entityIds(proposal.tasks)]);
  return { added, updated, removed: [...oldIds].filter((id) => !nextIds.has(id)) };
}

export function buildOrderingChanges(original: AIProjectContext, proposal: TransformedProject) {
  const changes: {
    entityType: "phase" | "task";
    entityId: string;
    entityTitle: string;
    fromPosition: number;
    toPosition: number;
    phaseName?: string;
  }[] = [];
  const nextPhaseOrder = proposal.phases
    .flatMap((phase) => (phase.id ? [phase.id] : []))
    .filter((id) => original.phases.some((phase) => phase.id === id));
  const retainedPhaseOrder = original.phases
    .map((phase) => phase.id)
    .filter((id) => nextPhaseOrder.includes(id));
  const nextPhasePositions = new Map(nextPhaseOrder.map((id, index) => [id, index + 1] as const));
  const retainedPhasePositions = new Map(
    retainedPhaseOrder.map((id, index) => [id, index + 1] as const),
  );
  original.phases.forEach((phase) => {
    const toPosition = nextPhasePositions.get(phase.id);
    const fromPosition = retainedPhasePositions.get(phase.id);
    if (toPosition !== undefined && fromPosition !== undefined && toPosition !== fromPosition) {
      changes.push({
        entityType: "phase",
        entityId: phase.id,
        entityTitle: phase.name,
        fromPosition,
        toPosition,
      });
    }
  });
  for (const phase of original.phases) {
    const before = original.tasks.filter((task) => task.phaseId === phase.id);
    const afterIds = proposal.tasks.filter(
      (task) =>
        task.id !== null && task.phaseId === phase.id && before.some((old) => old.id === task.id),
    ).flatMap((task) => (task.id ? [task.id] : []));
    const retainedIds = before.map((task) => task.id).filter((id) => afterIds.includes(id));
    const afterPositions = new Map(afterIds.map((id, index) => [id, index + 1] as const));
    const retainedPositions = new Map(retainedIds.map((id, index) => [id, index + 1] as const));
    before.forEach((task) => {
      const toPosition = afterPositions.get(task.id);
      const fromPosition = retainedPositions.get(task.id);
      if (toPosition !== undefined && fromPosition !== undefined && toPosition !== fromPosition) {
        changes.push({
          entityType: "task",
          entityId: task.id,
          entityTitle: task.title,
          phaseName: phase.name,
          fromPosition,
          toPosition,
        });
      }
    });
  }
  return changes;
}

function buildDependencyChanges(original: AIProjectContext, proposal: TransformedProject) {
  const before = dependencyEdges(
    original.tasks,
    (id) => original.tasks.find((item) => item.id === id)?.title ?? id,
  );
  const proposedTitles = new Map(
    proposal.tasks.flatMap((task) => {
      const key = task.id ?? task.ref;
      return key ? [[key, task.title] as const] : [];
    }),
  );
  const after = dependencyEdges(
    proposal.tasks,
    (id) => proposedTitles.get(id) ?? original.tasks.find((item) => item.id === id)?.title ?? id,
  );
  const removed = [...before]
    .filter(([key]) => !after.has(key))
    .map(([, edge]) => ({ action: "REMOVED" as const, ...edge }));
  const added = [...after]
    .filter(([key]) => !before.has(key))
    .map(([, edge]) => ({ action: "ADDED" as const, ...edge }));
  return [...removed, ...added];
}

function dependencyEdges(
  tasks: { id: string | null; ref?: string | null; title: string; dependencies: string[] }[],
  titleForDependency: (id: string) => string,
): Map<string, { taskTitle: string; dependsOnTitle: string }> {
  return new Map(
    tasks.flatMap((task) => {
      const taskId = task.id ?? task.ref;
      return taskId
        ? task.dependencies.map(
            (dependencyId) =>
              [
                `${taskId}\u0000${dependencyId}`,
                { taskTitle: task.title, dependsOnTitle: titleForDependency(dependencyId) },
              ] as const,
          )
        : [];
    }),
  );
}

function entityIds(entities: { id: string | null }[]) {
  const ids: string[] = [];
  for (const entity of entities) {
    if (entity.id) ids.push(entity.id);
  }
  return ids;
}

interface TransformationChange {
  type: string;
  entityId: string | null;
  entityName: string;
  field: string;
  before: unknown;
  after: unknown;
}

function compareFields(
  changes: TransformationChange[],
  input: {
    type: string;
    entityId: string | null;
    entityName: string;
    before: Record<string, unknown>;
    after: Record<string, unknown>;
    fields: string[];
  },
) {
  for (const field of input.fields) {
    if (JSON.stringify(input.before[field]) !== JSON.stringify(input.after[field]))
      changes.push({
        type: input.type,
        entityId: input.entityId,
        entityName: input.entityName,
        field,
        before: input.before[field],
        after: input.after[field],
      });
  }
}

function fieldChanges(
  original: AIProjectContext,
  proposal: TransformedProject,
): TransformationChange[] {
  const changes: TransformationChange[] = [];
  compareFields(changes, {
    type: "PROJECT_UPDATED",
    entityId: null,
    entityName: proposal.name,
    before: original.project,
    after: proposal,
    fields: ["name", "description", "status", "priority", "startDate", "dueDate", "color", "icon"],
  });
  appendPhaseChanges(changes, original.phases, proposal.phases);
  appendTaskChanges(changes, original.tasks, proposal.tasks);
  return changes;
}

function appendPhaseChanges(
  changes: TransformationChange[],
  original: AIProjectContext["phases"],
  proposed: TransformedProject["phases"],
) {
  const oldPhases = new Map(original.map((phase) => [phase.id, phase]));
  for (const phase of proposed) {
    const old = phase.id ? oldPhases.get(phase.id) : undefined;
    if (old)
      compareFields(changes, {
        type: "PHASE_UPDATED",
        entityId: phase.id,
        entityName: phase.name,
        before: old,
        after: phase,
        fields: ["name", "description", "startDate", "dueDate", "position", "isOnHold"],
      });
    else
      changes.push({
        type: "PHASE_ADDED",
        entityId: null,
        entityName: phase.name,
        field: "entity",
        before: null,
        after: phase,
      });
  }
  for (const phase of original) {
    if (!proposed.some((item) => item.id === phase.id))
      changes.push({
        type: "PHASE_DELETED",
        entityId: phase.id,
        entityName: phase.name,
        field: "entity",
        before: phase,
        after: null,
      });
  }
}

function appendTaskChanges(
  changes: TransformationChange[],
  original: AIProjectContext["tasks"],
  proposed: TransformedProject["tasks"],
) {
  const oldTasks = new Map(original.map((task) => [task.id, task]));
  for (const task of proposed) {
    const old = task.id ? oldTasks.get(task.id) : undefined;
    if (old)
      compareFields(changes, {
        type: "TASK_UPDATED",
        entityId: task.id,
        entityName: task.title,
        before: old,
        after: task,
        fields: [
          "title",
          "description",
          "status",
          "priority",
          "estimatedMinutes",
          "startDate",
          "dueDate",
          "phaseId",
          "dependencies",
        ],
      });
    else
      changes.push({
        type: "TASK_ADDED",
        entityId: null,
        entityName: task.title,
        field: "entity",
        before: null,
        after: task,
      });
  }
  for (const task of original) {
    if (!proposed.some((item) => item.id === task.id))
      changes.push({
        type: "TASK_DELETED",
        entityId: task.id,
        entityName: task.title,
        field: "entity",
        before: task,
        after: null,
      });
  }
}

interface SaveProposalResponseInput {
  repository: ReturnType<typeof createProjectAiRepository>;
  ownerId: string;
  projectId: string;
  originalSnapshot: string;
  projectRevision: number;
  original: AIProjectContext;
  summary: string;
  result: TransformedProject;
  intent: TransformationIntent;
  policy: OperationPolicy;
  includeDebug: boolean;
  startedAt: number;
  instruction: string;
  recommendedPromptId?: RecommendedPromptId;
}

export async function saveProposalResponse(input: SaveProposalResponseInput) {
  const proposalId = crypto.randomUUID();
  await input.repository.saveProposal({
    id: proposalId,
    ownerId: input.ownerId,
    projectId: input.projectId,
    originalSnapshot: input.originalSnapshot,
    projectRevision: input.projectRevision,
    proposal: {
      kind: "planie-transformation-v1",
      project: input.result,
      intent: input.intent,
      policy: input.policy,
    },
    expiresAt: Date.now() + PROPOSAL_TTL_MS,
  });
  const expiresAt = new Date(Date.now() + PROPOSAL_TTL_MS).toISOString();
  const originalTasks = new Map(input.original.tasks.map((task) => [task.id, task]));
  const proposedTasks = new Map(
    input.result.tasks.flatMap((task) => (task.ref ? [[task.ref, task] as const] : [])),
  );
  const taskReplacements = input.intent.operations
    .filter((operation) => operation.operation === "SPLIT_REPLACE")
    .flatMap((operation) => operation.replacementMappings ?? [])
    .map((mapping) => ({
      operation: "SPLIT_REPLACE" as const,
      destructive: true as const,
      originalTaskId: mapping.originalTaskId,
      originalTaskTitle: originalTasks.get(mapping.originalTaskId)?.title ?? mapping.originalTaskId,
      replacementTasks: mapping.replacementTaskRefs.flatMap((ref) => {
        const task = proposedTasks.get(ref);
        return task ? [{ ref, title: task.title }] : [];
      }),
      dependencyMapping: mapping.dependencyMapping,
    }));
  const response = {
    proposalId,
    recommendedPromptId: input.recommendedPromptId ?? null,
    summary: input.summary,
    originalProject: input.original,
    proposedProject: { project: input.result },
    changes: changeSummary(input.original, input.result),
    orderingChanges: buildOrderingChanges(input.original, input.result),
    dependencyChanges: buildDependencyChanges(input.original, input.result),
    fieldChanges: fieldChanges(input.original, input.result),
    taskReplacements,
    expiresAt,
  };
  if (!input.includeDebug) return response;
  return {
    ...response,
    debug: {
      provider: "Gemini",
      model: undefined,
      durationMs: Date.now() - input.startedAt,
      generatedAt: new Date().toISOString(),
      responseStatus: "success",
      stages: {
        projectContext: input.original,
        userInstruction: input.instruction,
        rawProviderResponse: null,
        parsedStructuredJson: input.result,
        zodValidation: "passed",
        domainValidation: "passed",
        finalProposedProject: input.result,
      },
    },
  };
}

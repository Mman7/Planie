import { Ionicons } from "@expo/vector-icons";
import { calculateProjectProgress, ProjectStatus } from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { ScreenContainer } from "@/components/layout/ScreenContainer";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  type Option,
} from "@/components/ui/select";
import { ScreenState } from "@/components/ui/ScreenState";
import { Text } from "@/components/ui/text";
import { ProjectRole } from "@/constants/enums";
import { colors } from "@/constants/theme";
import { ApiError } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import {
  getProjectPlan,
  listMilestones,
  type Milestone,
  type ProjectPlan,
} from "../../services/planning";
import { forgetLastProjectId, rememberLastProjectId } from "../../services/last-project";
import {
  confirmProjectTransformation,
  deleteProject,
  generateProjectTransformation,
  getProject,
  isProjectId,
  rejectProjectTransformation,
  updateProject,
  type ProjectRecord,
  type ProjectTransformation,
} from "../../services/projects";
import { ProjectKanbanTab } from "../tabs/kanban/ProjectKanbanTab";
import { CreateTaskSheet } from "../tabs/tasks/CreateTaskSheet";
import { ProjectOverviewTab } from "../tabs/overview/ProjectOverviewTab";
import { TransformationReviewDialog } from "../TransformationReviewDialog";
import { ProjectSettingsTab } from "../tabs/settings/ProjectSettingsTab";
import { ProjectTasksTab } from "../tabs/tasks/ProjectTasksTab";
import { ProjectTimelineTab } from "../tabs/timeline/ProjectTimelineTab";

type Section = "overview" | "tasks" | "kanban" | "timeline" | "settings";

const TAB_OPTIONS = [
  { value: "overview", label: "Overview" },
  { value: "tasks", label: "Tasks" },
  { value: "kanban", label: "Board" },
  { value: "timeline", label: "Timeline" },
  { value: "settings", label: "Settings" },
] as const;

function formatTargetDate(iso: string | null | undefined) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function ProjectErrorView({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const unavailable = error instanceof ApiError && (error.status === 404 || error.status === 403);
  const message = error instanceof Error ? error.message : "Could not load project.";
  return (
    <ScreenState
      message={unavailable ? "This project is unavailable." : message}
      onRetry={unavailable ? undefined : onRetry}
      error
    />
  );
}

function UnderlineTabs({
  tabs,
  active,
  onSelect,
}: {
  tabs: readonly { value: Section; label: string }[];
  active: Section;
  onSelect: (next: Section) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      className="shrink-0 grow-0 border-b border-border"
      contentContainerClassName="flex-row gap-6 px-0.5"
    >
      {tabs.map((tab) => {
        const selected = tab.value === active;
        return (
          <Pressable
            key={tab.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            className={cn("border-b-2 py-3", selected ? "border-primary" : "border-transparent")}
            onPress={() => {
              onSelect(tab.value);
            }}
          >
            <Text
              className={cn(
                "text-[15px]",
                selected ? "font-bold text-foreground" : "font-medium text-muted-foreground",
              )}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function ProjectTabBody({
  section,
  project,
  plan,
  milestones,
  canEdit,
  onSelectSection,
}: {
  section: Section;
  project: ProjectRecord;
  plan: ProjectPlan;
  milestones: Milestone[];
  canEdit: boolean;
  onSelectSection: (next: Section) => void;
}) {
  switch (section) {
    case "overview":
      return (
        <ProjectOverviewTab
          project={project}
          phases={plan.phases}
          tasks={plan.tasks}
          milestones={milestones}
          canEdit={canEdit}
          onOpenTasks={() => {
            onSelectSection("tasks");
          }}
        />
      );
    case "tasks":
      return (
        <ProjectTasksTab
          projectId={project.id}
          projectName={project.name}
          phases={plan.phases}
          tasks={plan.tasks}
          dependencies={plan.dependencies}
          canEdit={canEdit}
        />
      );
    case "kanban":
      return (
        <ProjectKanbanTab
          projectId={project.id}
          projectName={project.name}
          phases={plan.phases}
          tasks={plan.tasks}
          dependencies={plan.dependencies}
          canEdit={canEdit}
        />
      );
    case "timeline":
      return (
        <ProjectTimelineTab
          projectId={project.id}
          projectName={project.name}
          phases={plan.phases}
          tasks={plan.tasks}
          dependencies={plan.dependencies}
          milestones={milestones}
          canEdit={canEdit}
        />
      );
    case "settings":
      return <ProjectSettingsTab project={project} />;
  }
}

function resolveProjectAccess(project: ProjectRecord, section: Section) {
  const role = project.accessRole ?? ProjectRole.Owner;
  const canEdit = role !== ProjectRole.Viewer && project.status !== ProjectStatus.Archived;
  const canManage = role === ProjectRole.Owner;
  const visibleTabs = canManage ? TAB_OPTIONS : TAB_OPTIONS.filter((t) => t.value !== "settings");
  const activeSection = !canManage && section === "settings" ? "overview" : section;
  return { canEdit, canManage, visibleTabs, activeSection };
}

function ProjectActionsMenu({
  project,
  canEdit,
  canManage,
  onTransform,
}: {
  project: ProjectRecord;
  canEdit: boolean;
  canManage: boolean;
  onTransform: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const isArchived = project.status === ProjectStatus.Archived;

  const toggleArchive = useMutation({
    mutationFn: () =>
      updateProject(project.id, {
        status: isArchived
          ? (project.archivedFromStatus ?? ProjectStatus.Active)
          : ProjectStatus.Archived,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (err) => {
      Alert.alert("Archive failed", err.message);
    },
  });

  const remove = useMutation({
    mutationFn: () => deleteProject(project.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      void forgetLastProjectId();
      router.replace("/(tabs)/projects");
    },
    onError: (err) => {
      Alert.alert("Delete failed", err.message);
    },
  });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" accessibilityLabel="Project actions">
            <Ionicons name="ellipsis-horizontal" size={18} color={colors.light.foreground} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {canEdit ? (
            <DropdownMenuItem onPress={onTransform}>
              <Ionicons name="sparkles-outline" size={15} color={colors.light.primary} />
              <Text>Transform with AI</Text>
            </DropdownMenuItem>
          ) : null}
          {canManage ? (
            <>
              {canEdit ? <DropdownMenuSeparator /> : null}
              <DropdownMenuItem
                disabled={toggleArchive.isPending}
                onPress={() => {
                  toggleArchive.mutate();
                }}
              >
                <Ionicons name="archive-outline" size={15} color={colors.light.foreground} />
                <Text>{isArchived ? "Unarchive project" : "Archive project"}</Text>
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                disabled={remove.isPending}
                onPress={() => {
                  setConfirmDeleteOpen(true);
                }}
              >
                <Ionicons name="trash-outline" size={15} color={colors.light.destructive} />
                <Text className="text-destructive">Delete project</Text>
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{`Delete "${project.name}"?`}</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the project, phases, and tasks.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              <Text>Cancel</Text>
            </AlertDialogCancel>
            <AlertDialogAction
              className="border-destructive bg-destructive"
              onPress={() => {
                remove.mutate();
              }}
            >
              <Text>Delete</Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function ProjectHeaderBlock({
  project,
  plan,
  canEdit,
  canManage,
  onAskAi,
  onTransform,
  onAddTask,
}: {
  project: ProjectRecord;
  plan: ProjectPlan;
  canEdit: boolean;
  canManage: boolean;
  onAskAi: () => void;
  onTransform: () => void;
  onAddTask: () => void;
}) {
  const router = useRouter();
  const progress = calculateProjectProgress(
    plan.tasks.map((t) => ({
      id: t.id,
      projectId: t.projectId,
      phaseId: t.phaseId,
      status: t.status,
      startDate: t.startDate,
      dueDate: t.dueDate,
    })),
  );
  const target = formatTargetDate(project.dueDate);
  const subtitle = target
    ? `${String(progress)}% done · Target ${target}`
    : `${String(progress)}% done`;

  return (
    <View className="gap-1.5">
      <Pressable
        accessibilityRole="button"
        className="mb-1 flex-row items-center gap-1.5 self-start py-1"
        onPress={() => {
          router.replace("/(tabs)/projects");
        }}
      >
        <Ionicons name="arrow-back" size={15} color={colors.light.mutedForeground} />
        <Text className="text-sm font-medium text-muted-foreground">Back to My Projects</Text>
      </Pressable>
      <Text className="text-[26px] font-bold tracking-tight text-foreground">{project.name}</Text>
      <Text className="mb-1.5 text-sm text-muted-foreground">{subtitle}</Text>
      <View className="flex-row items-center gap-2.5">
        <Button variant="outline" onPress={onAskAi}>
          <Text>Ask AI</Text>
        </Button>
        {canEdit || canManage ? (
          <ProjectActionsMenu
            project={project}
            canEdit={canEdit}
            canManage={canManage}
            onTransform={onTransform}
          />
        ) : null}
        {canEdit ? (
          <Button className="flex-1" onPress={onAddTask}>
            <Ionicons name="add" size={16} color={colors.light.primaryForeground} />
            <Text>Add task</Text>
          </Button>
        ) : null}
      </View>
    </View>
  );
}

function TransformWithAiCard({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [instruction, setInstruction] = useState("");
  const [quickPrompt, setQuickPrompt] = useState<Option>();
  const [proposal, setProposal] = useState<ProjectTransformation | null>(null);

  const generate = useMutation({
    mutationFn: () => generateProjectTransformation(projectId, instruction.trim()),
    onSuccess: (res) => {
      setProposal(res);
    },
    onError: (err) => {
      Alert.alert("Transform failed", err.message);
    },
  });

  const confirm = useMutation({
    mutationFn: ({
      proposalId,
      acknowledgeDeletions,
    }: {
      proposalId: string;
      acknowledgeDeletions: boolean;
    }) => confirmProjectTransformation(projectId, proposalId, acknowledgeDeletions),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      onClose();
    },
    onError: (err) => {
      Alert.alert("Could not apply changes", err.message);
    },
  });

  const reject = useMutation({
    mutationFn: (proposalId: string) => rejectProjectTransformation(projectId, proposalId),
    onSuccess: () => {
      onClose();
    },
  });

  if (proposal) {
    return (
      <TransformationReviewDialog
        proposal={proposal}
        visible
        busy={confirm.isPending || reject.isPending}
        onApply={(acknowledgeDeletions) => {
          confirm.mutate({ proposalId: proposal.proposalId, acknowledgeDeletions });
        }}
        onDiscard={() => {
          reject.mutate(proposal.proposalId);
        }}
      />
    );
  }

  return (
    <Card>
      <CardContent className="gap-3">
        <View className="gap-1.5">
          <Label>Quick prompt</Label>
          <Select
            value={quickPrompt}
            onValueChange={(value) => {
              setQuickPrompt(value);
              const prompt = RECOMMENDED_TRANSFORM_PROMPTS.find(
                (item) => item.id === value?.value,
              );
              if (prompt) setInstruction(prompt.instruction);
            }}
          >
            <SelectTrigger aria-label="Recommended quick prompt">
              <SelectValue placeholder="Choose a recommendation" />
            </SelectTrigger>
            <SelectContent>
              {RECOMMENDED_TRANSFORM_PROMPTS.map((prompt) => (
                <SelectItem key={prompt.id} value={prompt.id} label={prompt.label}>
                  {prompt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Text className="text-xs text-muted-foreground">
            Choosing a prompt fills the instruction. You can edit it before generating.
          </Text>
        </View>
        <View className="gap-1.5">
          <Label nativeID="transform-ai-label">Transform project with AI</Label>
          <Input
            aria-labelledby="transform-ai-label"
            placeholder="e.g. Split phase 1 into smaller tasks"
            value={instruction}
            onChangeText={(value) => {
              setQuickPrompt(undefined);
              setInstruction(value);
            }}
          />
        </View>
        <View className="flex-row items-center gap-2.5">
          <Button
            className="flex-1"
            disabled={generate.isPending || !instruction.trim()}
            onPress={() => {
              generate.mutate();
            }}
          >
            {generate.isPending ? (
              <>
                <Spinner color={colors.light.primaryForeground} label="Generating AI changes" />
                <Text>Generating…</Text>
              </>
            ) : (
              <Text>Generate</Text>
            )}
          </Button>
          <Button className="flex-1" title="Cancel" variant="secondary" onPress={onClose} />
        </View>
      </CardContent>
    </Card>
  );
}

const RECOMMENDED_TRANSFORM_PROMPTS = [
  {
    id: "organize-phases",
    label: "Split into clear project phases",
    instruction:
      "Split this project into a small number of reasonable, logically ordered phases. Keep existing tasks where possible, assign them to the best-fitting phase, and add only tasks needed to make the phases coherent.",
  },
  {
    id: "fill-gaps",
    label: "Add missing tasks",
    instruction:
      "Review this project and add the important missing tasks needed to complete it. Place each task in the most appropriate existing phase, creating a phase only if necessary.",
  },
  {
    id: "break-down-tasks",
    label: "Break down large tasks",
    instruction:
      "Identify tasks that are too broad and break them into smaller, actionable tasks while preserving the project's overall structure.",
  },
  {
    id: "improve-sequence",
    label: "Improve task sequencing",
    instruction:
      "Review the order of the project's phases and tasks, then arrange them into a practical sequence that reflects their dependencies.",
  },
] as const;

function ProjectDetails({
  projectId,
  initialSection,
}: {
  projectId: string;
  initialSection: Section;
}) {
  const router = useRouter();
  const [section, setSection] = useState<Section>(initialSection);
  const [addingTask, setAddingTask] = useState(false);
  const [transforming, setTransforming] = useState(false);

  const project = useQuery({
    queryKey: ["projects", "detail", projectId],
    queryFn: ({ signal }) => getProject(projectId, signal),
    meta: { private: true },
  });
  const plan = useQuery({
    queryKey: ["projects", "plan", projectId],
    queryFn: ({ signal }) => getProjectPlan(projectId, signal),
    meta: { private: true },
  });
  const milestones = useQuery({
    queryKey: ["projects", "milestones", projectId],
    queryFn: ({ signal }) => listMilestones(projectId, signal),
    meta: { private: true },
  });

  const isLoaded = project.isSuccess;
  useEffect(() => {
    if (isLoaded) void rememberLastProjectId(projectId);
  }, [isLoaded, projectId]);

  if (project.isPending || plan.isPending) {
    return <ScreenState message="Loading project…" loading />;
  }
  if (project.isError) {
    return (
      <ProjectErrorView
        error={project.error}
        onRetry={() => {
          void project.refetch();
        }}
      />
    );
  }
  if (plan.isError) {
    return (
      <ScreenState
        message={plan.error.message}
        onRetry={() => {
          void plan.refetch();
        }}
        error
      />
    );
  }

  const { canEdit, canManage, visibleTabs, activeSection } = resolveProjectAccess(
    project.data,
    section,
  );

  const projectContent = (
    <>
      <ProjectHeaderBlock
        project={project.data}
        plan={plan.data}
        canEdit={canEdit}
        canManage={canManage}
        onAskAi={() => {
          router.push("/(tabs)/assistant");
        }}
        onTransform={() => {
          setTransforming(true);
        }}
        onAddTask={() => {
          setAddingTask((v) => !v);
        }}
      />
      {addingTask ? (
        <CreateTaskSheet
          projectId={projectId}
          projectName={project.data.name}
          phases={plan.data.phases}
          defaultPhaseId={null}
          onClose={() => {
            setAddingTask(false);
          }}
        />
      ) : null}
      {transforming ? (
        <TransformWithAiCard
          projectId={projectId}
          onClose={() => {
            setTransforming(false);
          }}
        />
      ) : null}
      <UnderlineTabs tabs={visibleTabs} active={activeSection} onSelect={setSection} />
      <ProjectTabBody
        section={activeSection}
        project={project.data}
        plan={plan.data}
        milestones={milestones.data ?? []}
        canEdit={canEdit}
        onSelectSection={setSection}
      />
    </>
  );

  return (
    <View className="flex-1 gap-3.5">
      {activeSection === "tasks" || activeSection === "timeline" ? (
        projectContent
      ) : (
        <ScrollView contentContainerClassName="gap-3.5 pb-8">{projectContent}</ScrollView>
      )}
    </View>
  );
}

export function ProjectScreen({ projectId, section }: { projectId?: string; section: Section }) {
  return (
    <ScreenContainer scrollEnabled={false}>
      {isProjectId(projectId) ? (
        <ProjectDetails projectId={projectId} initialSection={section} />
      ) : (
        <ScreenState message="This project link is invalid." error />
      )}
    </ScreenContainer>
  );
}

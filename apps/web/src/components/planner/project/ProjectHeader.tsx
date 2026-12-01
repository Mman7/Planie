import { useState } from "react";
import { Check, Copy, Ellipsis, Plus, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import type { CreatePhasePayload, Project, ProjectTab } from "@/lib/planner-types";
import { cn } from "../view-common";
import { PhaseFormDialog } from "./phase-dialogs";
import { ConfirmDialog } from "./phase-group";
import { formatProjectDate } from "./project-overview";
import { ProjectTransformationDialog } from "./project-transformation-dialog";

const PROJECT_VIEWS = {
  overview: "Overview",
  tasks: "Tasks",
  kanban: "Board",
  timeline: "Timeline",
  settings: "Settings",
} satisfies Record<ProjectTab, string>;

export function ProjectHeader({
  project,
  onAssistant,
  onAddTask,
  onDeleteProject,
  onRefresh,
}: {
  project: Project;
  onAssistant: () => void;
  onAddTask: () => void;
  onDeleteProject: () => Promise<void>;
  onRefresh: () => Promise<void>;
}) {
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [transformOpen, setTransformOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const copyProjectJson = async () => {
    await navigator.clipboard.writeText(JSON.stringify(project, null, 2));
    setCopied(true);
    window.setTimeout(() => {
      setCopied(false);
    }, 2000);
  };

  return (
    <header className="mb-4 flex shrink-0 flex-wrap items-start justify-between gap-x-6 gap-y-4 sm:mb-5">
      <div className="min-w-0 max-w-full flex-1 basis-full sm:basis-72">
        <h1 className="text-2xl font-semibold tracking-tight wrap-break-word sm:text-[28px]">
          {project.name}
        </h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <div className="flex items-center gap-3">
            <Progress
              value={project.progress}
              aria-label="Project progress"
              className="w-24 sm:w-28"
            />
            <span className="tabular-nums">{project.progress}% done</span>
          </div>
          {project.dueDate && <span>Target {formatProjectDate(project.dueDate)}</span>}
        </div>
        {project.description && (
          <p className="mt-2 line-clamp-2 max-w-xl text-sm text-muted-foreground">
            {project.description}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="xl" onClick={onAssistant}>
          Ask AI
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button variant="outline" size="icon-xl" aria-label="Project actions" />}
          >
            <Ellipsis />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-44">
            <DropdownMenuItem
              className="min-h-10"
              onClick={() => {
                setTransformOpen(true);
              }}
            >
              <Sparkles /> Transform with AI
            </DropdownMenuItem>
            <DropdownMenuItem className="min-h-10" onClick={() => void copyProjectJson()}>
              {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy JSON"}
            </DropdownMenuItem>
            {project.accessRole === "OWNER" && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="min-h-10"
                  variant="destructive"
                  onClick={() => {
                    setDeleteOpen(true);
                  }}
                >
                  <Trash2 /> Delete project
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button size="xl" onClick={onAddTask}>
          <Plus /> Add task
        </Button>
      </div>
      <ProjectTransformationDialog
        projectId={project.id}
        onComplete={onRefresh}
        open={transformOpen}
        onOpenChange={setTransformOpen}
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${project.name}?`}
        description="This will permanently delete the project, phases, and tasks."
        onConfirm={onDeleteProject}
      />
    </header>
  );
}

export function ProjectNavigation({
  tab,
  canManageProject,
  onTabChange,
  onAddPhase,
}: {
  tab: ProjectTab;
  canManageProject: boolean;
  onTabChange: (tab: ProjectTab) => void;
  onAddPhase: (input: CreatePhasePayload) => Promise<string>;
}) {
  const [addPhaseOpen, setAddPhaseOpen] = useState(false);
  return (
    <>
      <nav aria-label="Project views" className="flex min-w-0 gap-3 overflow-x-auto sm:gap-5">
        {(Object.keys(PROJECT_VIEWS) as ProjectTab[])
          .filter((item) => item !== "settings" || canManageProject)
          .map((item) => (
            <button
              key={item}
              type="button"
              aria-current={tab === item ? "page" : undefined}
              onClick={() => {
                onTabChange(item);
              }}
              className={cn(
                "min-h-11 shrink-0 border-b-2 border-transparent px-0.5 text-sm whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                tab === item && "border-primary font-semibold text-primary",
              )}
            >
              {PROJECT_VIEWS[item]}
            </button>
          ))}
      </nav>
      {tab === "tasks" && (
        <Button
          size="xl"
          onClick={() => {
            setAddPhaseOpen(true);
          }}
        >
          <Plus /> Add phase
        </Button>
      )}
      {addPhaseOpen && (
        <PhaseFormDialog
          title="Add a phase"
          submitLabel="Add phase"
          onClose={() => {
            setAddPhaseOpen(false);
          }}
          onSubmit={async (input) => {
            await onAddPhase(input);
          }}
        />
      )}
    </>
  );
}

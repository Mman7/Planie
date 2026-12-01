"use client";

import { useCallback, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  FolderKanban,
  Inbox,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Menu,
  Settings as SettingsIcon,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useInboxSync } from "@/hooks/inbox/useInboxSync";
import { useCurrentUser } from "@/hooks/planner/useCurrentUser";
import { PlannerContext, usePlannerLayout } from "@/hooks/planner/usePlannerLayout";
import { usePlanningActions } from "@/hooks/planner/usePlanningActions";
import { useProjectActions } from "@/hooks/planner/useProjectActions";
import { fetchAllHydratedProjects, useProjectLoader } from "@/hooks/planner/useProjectLoader";
import { useProjectSelection } from "@/hooks/planner/useProjectSelection";
import { signOut, type CurrentUser } from "@/lib/auth";
import type { Project, ProjectTab, View } from "@/lib/planner-types";
import { useSettingsStore } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { AssistantPanel } from "./assistant-panel";

const navItems = [
  { id: "dashboard" as View, label: "Workspace", icon: LayoutDashboard },
  { id: "projects" as View, label: "My Projects", icon: FolderKanban },
  { id: "inbox" as View, label: "Inbox", icon: Inbox },
  { id: "assistant" as View, label: "Assistant", icon: Sparkles },
  { id: "templates" as View, label: "Templates", icon: ListTodo },
  { id: "settings" as View, label: "Settings", icon: SettingsIcon },
];

export function PlannerLayout({
  children,
  account,
}: {
  children: ReactNode;
  account: CurrentUser | null;
}) {
  const [selectedTab, setProjectTab] = useState<ProjectTab>();
  const defaultTaskView = useSettingsStore((state) => state.original?.workspace.defaultTaskView);
  const projectTab = selectedTab ?? (defaultTaskView === "BOARD" ? "kanban" : "tasks");
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [loading, setLoading] = useState(true);
  const [projectLoadError, setProjectLoadError] = useState<string | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [mobileAssistantOpen, setMobileAssistantOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const { user, rememberedProjectId, preferencesReady } = useCurrentUser(account);
  useInboxSync(preferencesReady ? user?.id : undefined);
  const pathname = usePathname();
  const router = useRouter();
  const { project = emptyProject, resumeProject } = useProjectSelection(
    projects,
    selectedProjectId,
    rememberedProjectId,
    user?.id,
  );
  useProjectLoader(Boolean(user), setProjects, setLoading, setProjectLoadError);
  const selectProject = useCallback(
    (id: string) => {
      if (projects.some((item) => item.id === id)) setSelectedProjectId(id);
    },
    [projects],
  );
  const navigate = (nextView: View) => {
    router.push(plannerPath(nextView, resumeProject?.id));
    setMobileNavOpen(false);
  };
  const openProject = (id: string, tab?: ProjectTab) => {
    setSelectedProjectId(id);
    setProjectTab(tab);
    router.push(plannerPath("projects", id));
  };
  const actions = {
    ...useProjectActions(project, setProjects, setSelectedProjectId),
    ...usePlanningActions(project, setProjects),
  };
  const refreshProjects = async () => {
    try {
      setProjects(await fetchAllHydratedProjects());
      setProjectLoadError(null);
    } catch (error) {
      setProjectLoadError("Could not load projects.");
      throw error;
    }
  };
  const value = {
    projectTab,
    project,
    user,
    projects,
    loading,
    projectLoadError,
    resumeProjectId: resumeProject?.id,
    selectProject,
    openProject,
    setProjectTab,
    ...actions,
    refreshProjects,
  };
  const activeView = pathname === "/" ? "dashboard" : (pathname.slice(1).split("/")[0] as View);
  return (
    <PlannerContext.Provider value={value}>
      <PlannerFrame
        activeView={activeView}
        project={project}
        user={user}
        navigate={navigate}
        mobileNavOpen={mobileNavOpen}
        setMobileNavOpen={setMobileNavOpen}
        assistantOpen={assistantOpen}
        setAssistantOpen={setAssistantOpen}
        mobileAssistantOpen={mobileAssistantOpen}
        setMobileAssistantOpen={setMobileAssistantOpen}
      >
        {children}
      </PlannerFrame>
    </PlannerContext.Provider>
  );
}

function plannerPath(view: View, resumeProjectId?: string) {
  if (view === "dashboard") return "/";
  if (view === "projects" && resumeProjectId)
    return `/project?id=${encodeURIComponent(resumeProjectId)}`;
  return `/${view}`;
}

const emptyProject: Project = {
  id: "",
  name: "Projects",
  description: "",
  status: "In progress",
  progress: 0,
  tone: "purple",
  edited: "",
  phases: [],
  unassignedTasks: [],
  dependencies: [],
};

function PlannerFrame({
  children,
  activeView,
  project,
  user,
  navigate,
  mobileNavOpen,
  setMobileNavOpen,
  assistantOpen,
  setAssistantOpen,
  mobileAssistantOpen,
  setMobileAssistantOpen,
}: {
  children: ReactNode;
  activeView: View;
  project: Project;
  user: CurrentUser | null;
  navigate: (view: View) => void;
  mobileNavOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;
  assistantOpen: boolean;
  setAssistantOpen: (open: boolean) => void;
  mobileAssistantOpen: boolean;
  setMobileAssistantOpen: (open: boolean) => void;
}) {
  const newLocal = "w-[230px] p-0";
  return (
    <div className="h-dvh overflow-hidden bg-[#f6f4fa] text-[#211d31]">
      <div className="flex h-full min-h-0">
        <Sidebar activeView={activeView} onNavigate={navigate} user={user} />
        <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
          <SheetContent side="left" className={newLocal}>
            <SheetHeader className="sr-only">
              <SheetTitle>Navigation</SheetTitle>
            </SheetHeader>
            <Sidebar activeView={activeView} onNavigate={navigate} mobile user={user} />
          </SheetContent>
        </Sheet>
        <main
          className={cn(
            "min-h-0 min-w-0 flex-1",
            activeView === "assistant" ? "flex flex-col overflow-hidden" : "overflow-y-auto",
            activeView === "project" &&
              "overflow-x-hidden has-[[data-project-board]]:flex has-[[data-project-board]]:flex-col has-[[data-project-board]]:overflow-y-hidden",
          )}
        >
          <MobileHeader
            onOpenNav={() => {
              setMobileNavOpen(true);
            }}
            onOpenAssistant={
              activeView === "assistant"
                ? undefined
                : () => {
                    setMobileAssistantOpen(true);
                  }
            }
          />
          <div
            className={cn(
              "mx-auto px-4 py-6 md:px-8 md:py-8",
              "has-[[data-project-board]]:flex has-[[data-project-board]]:min-h-0 has-[[data-project-board]]:w-full has-[[data-project-board]]:flex-1 has-[[data-project-board]]:flex-col",
              activeView === "assistant" &&
                "min-h-0 w-full flex-1 px-2 py-2 sm:px-4 md:px-5 md:py-5",
            )}
          >
            {children}
          </div>
        </main>
        {activeView === "project" && (
          <aside
            className={cn(
              "hidden h-full w-71.5 shrink-0 overflow-hidden border-l border-[#e5e7ef] bg-white xl:block",
              !assistantOpen && "w-14",
            )}
          >
            {assistantOpen ? (
              <AssistantPanel
                project={project}
                onClose={() => {
                  setAssistantOpen(false);
                }}
              />
            ) : (
              <Button
                variant="ghost"
                size="icon"
                className="m-3 rounded-full bg-[#f0edfa] text-[#7663c8]"
                onClick={() => {
                  setAssistantOpen(true);
                }}
                aria-label="Open assistant"
                aria-expanded={false}
              >
                <Sparkles />
              </Button>
            )}
          </aside>
        )}
        <Sheet
          open={activeView !== "assistant" && mobileAssistantOpen}
          onOpenChange={setMobileAssistantOpen}
        >
          <SheetContent side="right" className="w-full max-w-90 p-0">
            <SheetTitle className="sr-only">Project assistant</SheetTitle>
            <AssistantPanel
              project={project}
              onClose={() => {
                setMobileAssistantOpen(false);
              }}
            />
          </SheetContent>
        </Sheet>
      </div>
    </div>
  );
}

function MobileHeader({
  onOpenNav,
  onOpenAssistant,
}: {
  onOpenNav: () => void;
  onOpenAssistant?: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center justify-between border-b border-[#e5e7ef] bg-white/70 px-4 py-2 md:hidden">
      <Button variant="ghost" size="icon" onClick={onOpenNav} aria-label="Open navigation">
        <Menu />
      </Button>
      <span className="font-semibold">Planie</span>
      {onOpenAssistant ? (
        <Button variant="ghost" size="icon" onClick={onOpenAssistant} aria-label="Open assistant">
          <Sparkles />
        </Button>
      ) : (
        <span className="size-8" aria-hidden="true" />
      )}
    </div>
  );
}

function Sidebar({
  activeView,
  onNavigate,
  user,
  mobile = false,
}: {
  activeView: View;
  onNavigate: (view: View) => void;
  user: CurrentUser | null;
  mobile?: boolean;
}) {
  const { loading } = usePlannerLayout();
  const workspaceName = useSettingsStore((state) => state.original?.workspace.name);
  return (
    <aside
      className={cn(
        "flex h-full w-57.5 shrink-0 flex-col border-r border-[#e5e7ef] bg-white px-3 py-5",
        mobile ? "" : "hidden md:flex",
      )}
    >
      <button
        className="mb-8 flex items-center gap-2 px-3 text-left"
        onClick={() => {
          onNavigate("dashboard");
        }}
      >
        <span className="grid size-6 place-items-center rounded-md bg-[#f0edfa] text-[#7663c8]">
          <Sparkles size={14} />
        </span>
        <span className="font-semibold tracking-tight">Planie</span>
      </button>
      <nav className="space-y-1" aria-label={workspaceName ?? "Workspace"}>
        {workspaceName && (
          <p className="truncate px-3 pb-1 text-xs font-medium text-muted-foreground">
            {workspaceName}
          </p>
        )}
        {navItems.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            disabled={id === "projects" && (loading || !user)}
            onClick={() => {
              onNavigate(id);
            }}
            className={cn(
              "flex h-9 w-full items-center gap-3 rounded-md px-3 text-sm text-[#5f6075] transition-colors hover:bg-[#f5f3fc] disabled:opacity-60",
              (activeView === id || (activeView === "project" && id === "projects")) &&
                "bg-[#f0edfa] font-medium text-[#7663c8]",
            )}
          >
            <Icon size={16} strokeWidth={1.8} />
            {label}
          </button>
        ))}
      </nav>
      <AccountMenu user={user} />
    </aside>
  );
}

function AccountMenu({ user }: { user: CurrentUser | null }) {
  const router = useRouter();
  return (
    <div className="group relative mt-auto border-t border-[#f0f1f5] px-3 pt-5">
      <button
        type="button"
        className="flex w-full items-center gap-3 rounded-md text-left outline-hidden focus-visible:ring-2 focus-visible:ring-[#7663c8]"
        aria-label="Open account menu"
      >
        <Avatar size="default" className="bg-[#e8e2fa] text-xs font-medium text-[#7663c8]">
          <AvatarImage src={user?.image ?? undefined} alt={user?.name ?? "User avatar"} />
          <AvatarFallback>{getInitials(user?.name)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className="truncate text-xs font-medium">{user?.name ?? "Loading..."}</p>
          <p className="truncate text-[11px] text-[#858698]">{user?.email ?? ""}</p>
        </div>
      </button>
      <div className="invisible absolute right-3 bottom-full z-50 pb-2 opacity-0 transition-[opacity,transform] group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
        <div className="w-44 translate-y-1 rounded-lg border border-[#e2e4ec] bg-white p-1 shadow-lg transition-transform group-hover:translate-y-0 group-focus-within:translate-y-0">
          <button
            type="button"
            className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm text-red-600 outline-hidden hover:bg-red-50 focus:bg-red-50"
            onClick={() => {
              void signOut().then(() => {
                router.replace("/login");
              });
            }}
          >
            <LogOut size={15} />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}

function getInitials(name?: string) {
  if (!name) return "?";
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

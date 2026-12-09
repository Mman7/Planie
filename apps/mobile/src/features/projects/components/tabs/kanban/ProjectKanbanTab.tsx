import type { TaskStatus } from "@repo/shared";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import type { ApiDependency, ApiPhase, ApiTask } from "../../../services/planning";
import { CreateTaskSheet } from "../tasks/CreateTaskSheet";
import { KanbanBoard } from "./KanbanBoard";
import { EMPTY_KANBAN_FILTERS, KanbanBoardControls } from "./KanbanBoardControls";
import { useKanbanDrag } from "./useKanbanDrag";
import {
  filterKanbanTasks,
  getBlockedTaskIds,
  sortKanbanTasks,
  summarizeKanbanTasks,
  type KanbanFilters,
  type KanbanSort,
} from "./kanban-utils";

function todayDateOnly() {
  const now = new Date();
  return `${String(now.getFullYear())}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function filterCount(filters: KanbanFilters) {
  return [filters.priority, filters.phaseId, filters.overdueOnly, filters.unassignedOnly].filter(
    Boolean,
  ).length;
}

export function ProjectKanbanTab({
  projectId,
  projectName,
  phases,
  tasks,
  dependencies,
  canEdit,
}: {
  projectId: string;
  projectName: string;
  phases: ApiPhase[];
  tasks: ApiTask[];
  dependencies: ApiDependency[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchDraft, setSearchDraft] = useState("");
  const [search, setSearch] = useState("");
  const [controlsOpen, setControlsOpen] = useState(false);
  const [addingStatus, setAddingStatus] = useState<TaskStatus | null>(null);
  const [filters, setFilters] = useState<KanbanFilters>(EMPTY_KANBAN_FILTERS);
  const [sort, setSort] = useState<KanbanSort>("manual");
  const today = useMemo(todayDateOnly, []);
  const drag = useKanbanDrag(projectId, tasks);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchDraft);
    }, 180);
    return () => {
      clearTimeout(timer);
    };
  }, [searchDraft]);

  const visibleTasks = useMemo(
    () => sortKanbanTasks(filterKanbanTasks(tasks, search, filters, today), sort),
    [filters, search, sort, tasks, today],
  );
  const summary = useMemo(() => summarizeKanbanTasks(tasks, today), [tasks, today]);
  const phaseById = useMemo(() => new Map(phases.map((phase) => [phase.id, phase])), [phases]);
  const blockedTaskIds = useMemo(
    () => getBlockedTaskIds(tasks, dependencies),
    [dependencies, tasks],
  );

  return (
    <View ref={drag.boardRef} onLayout={drag.onBoardLayout} className="relative gap-3.5">
      <KanbanBoard
        tasks={visibleTasks}
        taskCount={tasks.length}
        summary={summary}
        searchOpen={searchOpen}
        search={searchDraft}
        activeFilterCount={filterCount(filters)}
        scrollRef={drag.scrollRef}
        overlayStyle={drag.overlayStyle}
        phases={phaseById}
        today={today}
        canEdit={canEdit}
        draggingTask={drag.draggingTask}
        targetStatus={drag.targetStatus}
        onSearchToggle={() => {
          setSearchOpen((current) => !current);
        }}
        onSearchChange={setSearchDraft}
        onControlsOpen={() => {
          setControlsOpen(true);
        }}
        onAdd={setAddingStatus}
        onOpen={(taskId) => {
          router.push({
            pathname: "/projects/[projectId]/tasks/[taskId]",
            params: { projectId, taskId },
          });
        }}
        onScroll={drag.onScroll}
        onDragStart={drag.startDrag}
        onDragMove={drag.moveDrag}
        onDragEnd={drag.finishDrag}
        onDragCancel={drag.cancelDrag}
        blockedTaskIds={blockedTaskIds}
        onCardLayout={drag.registerCardLayout}
      />
      {controlsOpen ? (
        <KanbanBoardControls
          phases={phases}
          filters={filters}
          sort={sort}
          onChange={setFilters}
          onSort={setSort}
          onClose={() => {
            setControlsOpen(false);
          }}
        />
      ) : null}
      {addingStatus ? (
        <CreateTaskSheet
          projectId={projectId}
          projectName={projectName}
          phases={phases}
          defaultPhaseId={null}
          defaultStatus={addingStatus}
          onClose={() => {
            setAddingStatus(null);
          }}
        />
      ) : null}
    </View>
  );
}

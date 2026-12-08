import { useRouter } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import type { ApiDependency, ApiPhase, ApiTask, Milestone } from "../../../services/planning";
import { TimelineGrid } from "./TimelineGrid";
import { TimelineToolbar } from "./TimelineToolbar";
import type { TimelineDisplayRow, TimelineGridHandle } from "./timeline.types";
import {
  addDays,
  parseDateOnly,
  startOfUnit,
  todayDateOnly,
  type TimelineZoom,
} from "./timeline-date-utils";
import { useTaskTimelineMutation } from "./useTaskTimelineMutation";

const MAX_RANGE_DAYS: Record<TimelineZoom, number> = {
  day: 365,
  week: 730,
  month: 1825,
  quarter: 1825,
};

const ZOOM_PADDING: Record<TimelineZoom, number> = {
  day: 14,
  week: 28,
  month: 90,
  quarter: 180,
};

function getRange(
  phases: ApiPhase[],
  tasks: ApiTask[],
  milestones: Milestone[],
  zoom: TimelineZoom,
) {
  const dates = [
    todayDateOnly(),
    ...phases.flatMap((phase) => [phase.startDate, phase.dueDate, phase.endDate].filter(Boolean)),
    ...tasks.flatMap((task) => [task.startDate, task.dueDate].filter(Boolean)),
    ...milestones.map((milestone) => milestone.dueDate),
  ].filter((date): date is string => Boolean(date && parseDateOnly(date)));
  dates.sort();
  const first = dates[0] ?? todayDateOnly();
  const last = dates[dates.length - 1] ?? todayDateOnly();
  const today = todayDateOnly();
  let start = startOfUnit(addDays(first, -ZOOM_PADDING[zoom]), zoom);
  let end = addDays(last, ZOOM_PADDING[zoom]);
  const horizon = MAX_RANGE_DAYS[zoom];
  const earliestAllowed = addDays(today, -horizon);
  const latestAllowed = addDays(today, horizon);
  if (start < earliestAllowed) start = startOfUnit(earliestAllowed, zoom);
  if (end > latestAllowed) end = latestAllowed;
  if (end <= start) end = addDays(start, 1);
  return { start, end };
}

function formatRange(start: string, end: string) {
  const startDate = parseDateOnly(start);
  const endDate = parseDateOnly(end);
  if (!startDate || !endDate) return `${start} to ${end}`;
  const format = (date: Date) =>
    date.toLocaleDateString("en-US", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  return `${format(startDate)} to ${format(endDate)}`;
}

export function ProjectTimelineTab({
  projectId,
  projectName,
  phases,
  tasks,
  dependencies,
  milestones,
  canEdit,
}: {
  projectId: string;
  projectName: string;
  phases: ApiPhase[];
  tasks: ApiTask[];
  dependencies: ApiDependency[];
  milestones: Milestone[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const gridRef = useRef<TimelineGridHandle>(null);
  const [zoom, setZoom] = useState<TimelineZoom>("week");
  const [collapsedPhases, setCollapsedPhases] = useState<Set<string>>(() => new Set());
  const [showDependencies, setShowDependencies] = useState(true);
  const [compactSidebar, setCompactSidebar] = useState(false);
  const saveDates = useTaskTimelineMutation(projectId);
  const range = useMemo(
    () => getRange(phases, tasks, milestones, zoom),
    [milestones, phases, tasks, zoom],
  );

  const rows = useMemo<TimelineDisplayRow[]>(() => {
    const result: TimelineDisplayRow[] = [];
    const sortedPhases = [...phases].sort((a, b) => a.position - b.position);
    const appendPhase = (phase: ApiPhase | null, name: string, key: string) => {
      const phaseTasks = tasks
        .filter((task) => (task.phaseId ?? null) === phase?.id)
        .sort((a, b) => a.position - b.position);
      const collapsed = collapsedPhases.has(key);
      result.push({ kind: "phase", key, phase, name, tasks: phaseTasks, collapsed });
      if (!collapsed) {
        result.push(
          ...phaseTasks.map((task) => ({ kind: "task" as const, key: `task:${task.id}`, task })),
        );
      }
    };
    sortedPhases.forEach((phase) => {
      appendPhase(phase, phase.name, phase.id);
    });
    if (tasks.some((task) => task.phaseId === null)) {
      appendPhase(null, "Unassigned", "unassigned");
    }
    return result;
  }, [collapsedPhases, phases, tasks]);

  const changeZoom = useCallback(
    (next: TimelineZoom) => {
      if (next === zoom) return;
      const centerDate = gridRef.current ? gridRef.current.getCenterDate() : todayDateOnly();
      setZoom(next);
      requestAnimationFrame(() => {
        gridRef.current?.scrollToDate(centerDate);
      });
    },
    [zoom],
  );

  const openTask = (taskId: string) => {
    router.push({
      pathname: "/projects/[projectId]/tasks/[taskId]",
      params: { projectId, taskId },
    });
  };

  return (
    <View className="min-h-[420px] flex-1">
      <TimelineToolbar
        projectName={projectName}
        rangeLabel={formatRange(range.start, range.end)}
        zoom={zoom}
        showDependencies={showDependencies}
        compactSidebar={compactSidebar}
        onZoomChange={changeZoom}
        onToday={() => {
          gridRef.current?.scrollToDate(todayDateOnly());
        }}
        onToggleDependencies={() => {
          setShowDependencies((visible) => !visible);
        }}
        onToggleSidebar={() => {
          setCompactSidebar((compact) => !compact);
        }}
      />
      <TimelineGrid
        ref={gridRef}
        rows={rows}
        tasks={tasks}
        dependencies={dependencies}
        milestones={milestones}
        rangeStart={range.start}
        rangeEnd={range.end}
        zoom={zoom}
        compactSidebar={compactSidebar}
        showDependencies={showDependencies}
        canEdit={canEdit}
        savingTaskId={saveDates.isPending ? saveDates.variables.taskId : undefined}
        onTogglePhase={(phaseId) => {
          setCollapsedPhases((current) => {
            const next = new Set(current);
            if (next.has(phaseId)) next.delete(phaseId);
            else next.add(phaseId);
            return next;
          });
        }}
        onTaskSelect={openTask}
        onTaskDateChange={(taskId, startDate, dueDate) => {
          saveDates.mutate({ taskId, startDate, dueDate });
        }}
      />
    </View>
  );
}

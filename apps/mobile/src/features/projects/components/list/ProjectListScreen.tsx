import { ProjectStatus } from "@repo/shared";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { ScreenContainer } from "@/components/layout/ScreenContainer";
import { Button } from "@/components/ui/Button";
import { ScreenState } from "@/components/ui/ScreenState";
import { ProjectRole } from "@/constants/enums";
import { theme } from "@/constants/theme";
import { cn } from "@/lib/utils";
import { useProjectsWithPlans } from "../../hooks/useProjectsWithPlans";
import { listProjects, type ProjectRecord } from "../../services/projects";
import { ProjectRowsCard } from "./ProjectListCard";

type ProjectFilter = "all" | "owned" | "shared" | "archived";

const FILTER_OPTIONS: { value: ProjectFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "owned", label: "Owned" },
  { value: "shared", label: "Shared" },
  { value: "archived", label: "Archived" },
];

function filterUniqueProjects(
  pages: { items: ProjectRecord[]; total: number }[] | undefined,
  search: string,
  filter: ProjectFilter,
) {
  const rows = pages ? pages.flatMap((page) => page.items) : [];
  const uniqueRows = Array.from(new Map(rows.map((p) => [p.id, p])).values());
  const query = search.trim().toLowerCase();
  const visibleRows = uniqueRows.filter((p) => {
    if (query && !p.name.toLowerCase().includes(query)) return false;
    if (filter === "archived") return p.status === ProjectStatus.Archived;
    if (filter === "owned") {
      return (
        p.status !== ProjectStatus.Archived &&
        (p.accessRole ?? ProjectRole.Owner) === ProjectRole.Owner
      );
    }
    if (filter === "shared") {
      return (
        p.status !== ProjectStatus.Archived &&
        Boolean(p.accessRole && p.accessRole !== ProjectRole.Owner)
      );
    }
    return true;
  });
  const total = pages?.[0]?.total ?? uniqueRows.length;
  return { visibleRows, total };
}

export function ProjectListScreen() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ProjectFilter>("all");
  const projects = useInfiniteQuery({
    queryKey: ["projects", "list"],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => listProjects(pageParam, signal),
    getNextPageParam: ({ page, limit, total }) => (page * limit < total ? page + 1 : undefined),
    meta: { private: true },
  });

  const { visibleRows, total } = filterUniqueProjects(projects.data?.pages, search, filter);
  const planByProject = useProjectsWithPlans(visibleRows);

  return (
    <ScreenContainer title="My Projects" subtitle="Find your own, shared, and archived projects.">
      <View className="flex-row gap-2.5">
        <View className="flex-1">
          <Button
            title="+ Create project"
            onPress={() => {
              router.push("/projects/create");
            }}
          />
        </View>
        <Button
          title="Templates"
          secondary
          onPress={() => {
            router.push("/projects/templates");
          }}
        />
      </View>
      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder="Search projects"
        placeholderTextColor={theme.colors.muted}
        className="min-h-[44px] rounded-[10px] border border-border bg-card px-4 text-[15px] text-foreground"
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="flex-row gap-2"
      >
        {FILTER_OPTIONS.map((opt) => {
          const active = opt.value === filter;
          return (
            <Pressable
              key={opt.value}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              className={cn(
                "rounded-full border border-border bg-card px-3.5 py-2",
                active && "border-primary bg-secondary",
              )}
              onPress={() => {
                setFilter(opt.value);
              }}
            >
              <Text
                className={cn(
                  "text-[13px] font-semibold text-muted-foreground",
                  active && "text-primary",
                )}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {projects.isSuccess ? (
        <Text className="text-[13px] text-muted-foreground">
          {`${String(visibleRows.length)} of ${String(total)} projects`}
        </Text>
      ) : null}
      {projects.isPending ? <ScreenState message="Loading projects…" loading /> : null}
      {projects.isError ? (
        <ScreenState
          message={projects.error.message}
          error
          onRetry={() => {
            void (projects.isFetchNextPageError ? projects.fetchNextPage() : projects.refetch());
          }}
        />
      ) : null}
      {projects.isSuccess && visibleRows.length === 0 ? (
        <ScreenState message="No projects match your search." />
      ) : null}
      <ProjectRowsCard projects={visibleRows} planByProject={planByProject} />
      {projects.hasNextPage ? (
        <View className="mt-1">
          <Button
            title="Load more"
            secondary
            disabled={projects.isFetchingNextPage}
            onPress={() => {
              void projects.fetchNextPage();
            }}
          />
        </View>
      ) : null}
    </ScreenContainer>
  );
}

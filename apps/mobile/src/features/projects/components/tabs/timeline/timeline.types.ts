import type { ApiPhase, ApiTask } from "../../../services/planning";

export type TimelineGridHandle = {
  getCenterDate: () => string;
  scrollToDate: (date: string) => void;
};

export type TimelineDisplayRow =
  | {
      kind: "phase";
      key: string;
      phase: ApiPhase | null;
      name: string;
      tasks: ApiTask[];
      collapsed: boolean;
    }
  | { kind: "task"; key: string; task: ApiTask };

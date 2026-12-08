import {
  addDays,
  dateToPosition,
  differenceInDays,
  getTimelineColumns,
  snapDateDelta,
  taskBarGeometry,
  ZOOM_DAY_WIDTH,
} from "./timeline-date-utils";

describe("timeline date utilities", () => {
  it("calculates UTC date positions without timezone shifts", () => {
    expect(differenceInDays("2026-12-31", "2027-01-01")).toBe(1);
    expect(dateToPosition("2026-12-02", "2026-12-01", "day")).toBe(ZOOM_DAY_WIDTH.day);
  });

  it("handles leap years and month boundaries", () => {
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDays("2024-02-29", 1)).toBe("2024-03-01");
  });

  it("creates deterministic columns for every zoom", () => {
    expect(getTimelineColumns("2026-01-01", "2026-01-03", "day")).toEqual([
      "2026-01-01",
      "2026-01-02",
      "2026-01-03",
    ]);
    expect(getTimelineColumns("2026-01-15", "2026-04-01", "month")).toEqual([
      "2026-01-01",
      "2026-02-01",
      "2026-03-01",
      "2026-04-01",
    ]);
    expect(getTimelineColumns("2026-04-01", "2026-12-31", "quarter")).toEqual([
      "2026-04-01",
      "2026-07-01",
      "2026-10-01",
    ]);
  });

  it("uses inclusive task widths and rejects incomplete ranges", () => {
    expect(taskBarGeometry("2026-01-01", "2026-01-01", "2026-01-01", "day")).toEqual({
      x: 0,
      width: ZOOM_DAY_WIDTH.day,
    });
    expect(taskBarGeometry(null, "2026-01-03", "2026-01-01", "day")).toBeNull();
  });

  it("snaps drag deltas to the selected zoom unit", () => {
    expect(snapDateDelta(ZOOM_DAY_WIDTH.week * 10, "week")).toBe(7);
    expect(snapDateDelta(ZOOM_DAY_WIDTH.month * 40, "month")).toBe(30);
  });
});

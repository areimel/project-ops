import { describe, expect, it } from "vitest";
import { localDayKey, type CommitDay } from "../../shared/projects/record";
import { stackIcon, activityLabel, cardSections, commitWeeks } from "../../renderer/apps/projects/cardModel";

const NOW = new Date(2027, 0, 12, 15, 0).getTime();
const day = (n: number): string => localDayKey(new Date(2027, 0, 12 - n).getTime());

describe("cardSections", () => {
  it("caps tags and description on small and medium cards", () => {
    expect(cardSections("sm")).toEqual({ tagCap: 6, descLines: 3, details: false, activity: false, tasks: false, allOpenButtons: false });
    expect(cardSections("md")).toEqual({ tagCap: 12, descLines: 6, details: false, activity: false, tasks: false, allOpenButtons: false });
  });
  it("shows everything on a large card", () => {
    expect(cardSections("lg")).toEqual({ tagCap: null, descLines: null, details: true, activity: true, tasks: true, allOpenButtons: true });
  });
});

describe("commitWeeks", () => {
  it("gives 12 zero-filled weekly buckets, oldest first, ending today", () => {
    const w = commitWeeks([], NOW);
    expect(w).toHaveLength(12);
    expect(w.every((b) => b.value === 0)).toBe(true);
    expect(w[11].key).toBe(day(0));
    expect(w[0].key).toBe(day(77));
  });
  it("sums commits into the week that holds their day", () => {
    const days: CommitDay[] = [[day(0), 2], [day(6), 1], [day(7), 5], [day(83), 4], [day(84), 9]];
    const w = commitWeeks(days, NOW);
    expect(w[11].value).toBe(3);
    expect(w[10].value).toBe(5);
    expect(w[0].value).toBe(4);
    expect(w.reduce((a, b) => a + b.value, 0)).toBe(12);
  });
  it("titles a bucket with a count and singular", () => {
    const w = commitWeeks([[day(0), 1], [day(7), 4]], NOW);
    expect(w[11].title).toMatch(/^Week to .+: 1 commit$/);
    expect(w[10].title).toMatch(/^Week to .+: 4 commits$/);
    expect(w[9].title).toMatch(/: 0 commits$/);
  });
  it("honours a different number of weeks", () => {
    expect(commitWeeks([], NOW, 4)).toHaveLength(4);
  });
});

describe("activityLabel", () => {
  it("says the total and the latest week", () => {
    const weeks = [{ key: "a", value: 3 }, { key: "b", value: 1 }];
    expect(activityLabel(weeks)).toBe("Commits per week, last 2 weeks: 4 commits in all, 1 commit this week");
  });
  it("handles no weeks", () => {
    expect(activityLabel([])).toBe("Commits per week, last 0 weeks: 0 commits in all, 0 commits this week");
  });
});

describe("stackIcon", () => {
  it("gives a logo for react, docker and deno only", () => {
    expect(stackIcon("react")).toBe("react");
    expect(stackIcon("docker")).toBe("docker");
    expect(stackIcon("deno")).toBe("deno");
    expect(stackIcon("vue")).toBeNull();
    expect(stackIcon("constructor")).toBeNull();
  });
});

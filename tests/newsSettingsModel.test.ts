import { describe, expect, it } from "vitest";
import { newsRefreshLabel, newsRefreshOptions } from "../renderer/settings/newsSettingsModel";

describe("newsRefreshOptions", () => {
  it("offers Off and five intervals", () => {
    expect(newsRefreshOptions(30).map((o) => o.label)).toEqual(["Off", "15 minutes", "30 minutes", "1 hour", "3 hours", "6 hours"]);
  });
  it("adds a stored value that is not in the list, in order", () => {
    expect(newsRefreshOptions(45).map((o) => o.value)).toEqual([0, 15, 30, 45, 60, 180, 360]);
    expect(newsRefreshLabel(45)).toBe("45 minutes");
    expect(newsRefreshLabel(720)).toBe("12 hours");
    expect(newsRefreshLabel(0)).toBe("Off");
  });
});

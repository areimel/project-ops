import { describe, expect, it } from "vitest";
import { timeAgo } from "../renderer/utils/timeAgo";

const MIN = 60_000;

describe("timeAgo", () => {
  it("reads just now under a minute", () => expect(timeAgo(0, 59_000)).toBe("just now"));
  it("counts minutes under an hour", () => expect(timeAgo(0, 59 * MIN)).toBe("59 min ago"));
  it("counts hours under two days", () => expect(timeAgo(0, 47 * 60 * MIN)).toBe("47 h ago"));
  it("counts days after that", () => expect(timeAgo(0, 72 * 60 * MIN)).toBe("3 d ago"));
});

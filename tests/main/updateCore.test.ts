import { describe, expect, it } from "vitest";
import { cleanLines } from "../../electron/features/news/newsCore";
import {
  CHECK_INTERVAL_MS, fakeRelease, fakeState, installSupport, releaseFromInfo, shouldCheck, updateErrorText,
} from "../../electron/features/update/updateCore";
import { IDLE_UPDATE } from "../../shared/update";

const NOW = Date.UTC(2026, 11, 17, 9, 0);

describe("installSupport", () => {
  it("installs only from a packaged Linux .deb", () => {
    expect(installSupport({ packaged: true, platform: "linux", packageType: "deb" })).toEqual({ canInstall: true, installNote: null });
    expect(installSupport({ packaged: false, platform: "linux", packageType: "deb" }).canInstall).toBe(false);
    expect(installSupport({ packaged: true, platform: "linux", packageType: null }).installNote).toMatch(/\.deb/);
    expect(installSupport({ packaged: true, platform: "win32", packageType: null }).installNote).toMatch(/release page/);
  });
});

describe("releaseFromInfo", () => {
  it("keeps a newer version with plain-text notes and an ISO date", () => {
    const r = releaseFromInfo({ version: "v0.2.0", releaseDate: "2026-12-16T12:00:00Z", releaseNotes: "<h2>New</h2><ul><li>Update <b>notices</b></li><li>A &amp; B</li></ul>" }, "0.1.0");
    expect(r).toEqual({ version: "0.2.0", date: "2026-12-16T12:00:00.000Z", notes: "New\n- Update notices\n- A & B" });
  });
  it("joins notes given per version", () => {
    const r = releaseFromInfo({ version: "0.3.0", releaseNotes: [{ version: "0.3.0", note: "<p>Three</p>" }, { version: "0.2.0", note: null }] }, "0.1.0");
    expect(r?.notes).toBe("0.3.0\nThree\n0.2.0");
  });
  it("refuses a version that is not newer or not a version", () => {
    expect(releaseFromInfo({ version: "0.1.0" }, "0.1.0")).toBeNull();
    expect(releaseFromInfo({ version: "next" }, "0.1.0")).toBeNull();
  });
  it("drops a date that does not parse", () => {
    expect(releaseFromInfo({ version: "0.2.0", releaseDate: "soon" }, "0.1.0")?.date).toBeNull();
  });
});

describe("cleanLines", () => {
  it("drops scripts and empty lines and caps the length", () => {
    expect(cleanLines("<p>a</p><script>x()</script><p></p><p>b   c</p>", 100)).toBe("a\nb c");
    expect(cleanLines("x".repeat(50), 10)).toBe("x".repeat(10));
    expect(cleanLines(null, 10)).toBe("");
  });
});

describe("updateErrorText", () => {
  it("names network, rate limit, missing feed, checksum and a closed password prompt", () => {
    expect(updateErrorText(new Error("net::ERR_INTERNET_DISCONNECTED"), "check")).toMatch(/No connection/);
    expect(updateErrorText(new Error("HttpError: 403 Forbidden rate limit"), "check")).toMatch(/limiting/);
    expect(updateErrorText(new Error("Cannot find latest-linux.yml in the latest release artifacts: 404"), "check")).toMatch(/No release/);
    expect(updateErrorText(new Error("sha512 checksum mismatch, expected x"), "download")).toMatch(/checksum/);
    expect(updateErrorText(new Error("Command failed: pkexec ... Error executing command as another user: Request dismissed"), "install")).toMatch(/password prompt/);
  });
  it("falls back per step without leaking the raw message", () => {
    expect(updateErrorText(new Error("/home/me/secret path"), "download")).toBe("The download did not finish. Try again, or use the commands below.");
    expect(updateErrorText("weird", "check")).toBe("Could not check for updates. Try again later.");
  });
});

describe("shouldCheck", () => {
  const base = { enabled: true, setting: true, phase: "idle" as const, lastCheckAt: null, now: NOW };
  it("checks once a day while on and idle", () => {
    expect(shouldCheck(base)).toBe(true);
    expect(shouldCheck({ ...base, lastCheckAt: NOW - CHECK_INTERVAL_MS + 1 })).toBe(false);
    expect(shouldCheck({ ...base, lastCheckAt: NOW - CHECK_INTERVAL_MS, phase: "available" })).toBe(true);
  });
  it("never while off, in a dev build or mid-download", () => {
    expect(shouldCheck({ ...base, setting: false })).toBe(false);
    expect(shouldCheck({ ...base, enabled: false })).toBe(false);
    expect(shouldCheck({ ...base, phase: "downloading" })).toBe(false);
    expect(shouldCheck({ ...base, phase: "ready" })).toBe(false);
  });
});

describe("stand-ins", () => {
  const base = { ...IDLE_UPDATE, current: "0.1.0" };
  it("fakeRelease is one minor version up", () => {
    expect(fakeRelease("0.1.0").version).toBe("0.2.0");
    expect(fakeRelease("dev").version).toBe("0.1.0");
  });
  it("fakeState sets each phase", () => {
    expect(fakeState("current", base, NOW)).toMatchObject({ phase: "current", release: null, enabled: true, checkedAt: NOW });
    expect(fakeState("downloading", base, NOW)).toMatchObject({ phase: "downloading", percent: 42 });
    expect(fakeState("error", base, NOW)).toMatchObject({ phase: "available", error: expect.stringMatching(/download/) });
  });
});

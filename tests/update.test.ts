import { describe, expect, it } from "vitest";
import { defaultSettings, healSettingsPatch } from "../shared/settings";
import {
  IDLE_UPDATE, RELEASES_URL, compareVersions, debFileName, isNewer, isVersion, releasePageUrl, showsUpdateNotice, updateCommands, type UpdateState,
} from "../shared/update";

const release = { version: "0.2.0", date: null, notes: "" };
const state = (patch: Partial<UpdateState>): UpdateState => ({ ...IDLE_UPDATE, current: "0.1.0", enabled: true, ...patch });

describe("versions", () => {
  it("isVersion takes plain semantic versions only", () => {
    expect(isVersion("1.2.3")).toBe(true);
    expect(isVersion("1.2.3-beta.1")).toBe(true);
    for (const x of ["v1.2.3", "1.2", "1.2.3+build", "", " 1.2.3", null, 1]) expect(isVersion(x), String(x)).toBe(false);
  });
  it("compareVersions orders by number, then a pre-release before its release", () => {
    expect(compareVersions("0.10.0", "0.9.9")).toBe(1);
    expect(compareVersions("1.0.0", "1.0.0")).toBe(0);
    expect(compareVersions("1.0.0-beta", "1.0.0")).toBe(-1);
    expect(compareVersions("1.0.0", "1.0.0-rc.1")).toBe(1);
    expect(compareVersions("1.0.0-alpha", "1.0.0-beta")).toBe(-1);
  });
  it("isNewer refuses anything that is not a version", () => {
    expect(isNewer("0.2.0", "0.1.0")).toBe(true);
    expect(isNewer("0.1.0", "0.1.0")).toBe(false);
    expect(isNewer("garbage", "0.1.0")).toBe(false);
  });
});

describe("release links and commands", () => {
  it("names the release page and the .deb", () => {
    expect(RELEASES_URL).toBe("https://github.com/areimel/project-ops/releases");
    expect(releasePageUrl("0.2.0")).toBe(`${RELEASES_URL}/tag/v0.2.0`);
    expect(releasePageUrl(null)).toBe(RELEASES_URL);
    expect(releasePageUrl("../x")).toBe(RELEASES_URL);
    expect(debFileName("0.2.0")).toBe("project-ops_0.2.0_amd64.deb");
  });
  it("gives the Linux commands, and none elsewhere or for a bad version", () => {
    expect(updateCommands("0.2.0", "linux")).toEqual([
      "cd ~/Downloads",
      `curl -LO ${RELEASES_URL}/download/v0.2.0/project-ops_0.2.0_amd64.deb`,
      "sudo apt install ./project-ops_0.2.0_amd64.deb",
    ]);
    expect(updateCommands("0.2.0", "win32")).toBeNull();
    expect(updateCommands("0.2.0; rm -rf ~", "linux")).toBeNull();
  });
});

describe("showsUpdateNotice", () => {
  it("shows a known release unless it was skipped", () => {
    expect(showsUpdateNotice(state({ phase: "available", release }), "")).toBe(true);
    expect(showsUpdateNotice(state({ phase: "available", release }), "0.2.0")).toBe(false);
    expect(showsUpdateNotice(state({ phase: "ready", release }), "0.2.0")).toBe(true);
  });
  it("shows nothing without a release or in a build that cannot check", () => {
    expect(showsUpdateNotice(state({ phase: "current" }), "")).toBe(false);
    expect(showsUpdateNotice(state({ phase: "available", release, enabled: false }), "")).toBe(false);
  });
});

describe("update settings", () => {
  it("default to checking, nothing skipped", () => {
    expect(defaultSettings().updateCheck).toBe(true);
    expect(defaultSettings().updateSkippedVersion).toBe("");
  });
  it("heal keeps a boolean and a version or empty skip", () => {
    expect(healSettingsPatch({ updateCheck: false, updateSkippedVersion: "0.2.0" })).toEqual({ updateCheck: false, updateSkippedVersion: "0.2.0" });
    expect(healSettingsPatch({ updateSkippedVersion: "" })).toEqual({ updateSkippedVersion: "" });
    expect(healSettingsPatch({ updateCheck: "yes", updateSkippedVersion: "latest" })).toEqual({});
  });
});

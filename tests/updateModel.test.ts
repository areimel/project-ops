import { describe, expect, it } from "vitest";
import { IDLE_UPDATE, type UpdateState } from "../shared/update";
import {
  canCheck, updateCellLabel, updateDateText, updateDialogModel, updateStatusText, updateToastDue, updateToastText,
} from "../renderer/shell/update/updateModel";

const NOW = Date.UTC(2026, 11, 17, 12);
const release = { version: "0.2.0", date: "2026-12-12T10:00:00Z", notes: "Faster scans.\nA new dialog." };
const state = (over: Partial<UpdateState> = {}): UpdateState => ({
  ...IDLE_UPDATE, current: "0.1.0", enabled: true, phase: "available", release, checkedAt: NOW - 3 * 3600_000, canInstall: true, ...over,
});
const actions = (s: UpdateState, platform = "linux") => updateDialogModel(s, platform).buttons.map((b) => b.action);

describe("updateDateText", () => {
  it("writes the release's calendar day, month short", () => {
    expect(updateDateText("2026-12-12T23:30:00Z")).toBe("12 Dec 2026");
    expect(updateDateText("2027-01-05")).toBe("5 Jan 2027");
  });
  it("is null without a usable date", () => {
    expect(updateDateText(null)).toBeNull();
    expect(updateDateText("soon")).toBeNull();
    expect(updateDateText("2026-13-01")).toBeNull();
  });
});

describe("updateCellLabel", () => {
  it("names the step", () => {
    expect(updateCellLabel(state())).toBe("Update v0.2.0");
    expect(updateCellLabel(state({ phase: "downloading", percent: 41.6 }))).toBe("Downloading 42 %");
    expect(updateCellLabel(state({ phase: "downloading", percent: null }))).toBe("Downloading");
    expect(updateCellLabel(state({ phase: "ready" }))).toBe("Restart to update");
    expect(updateCellLabel(state({ phase: "installing" }))).toBe("Installing…");
  });
});

describe("canCheck and updateStatusText", () => {
  it("allows a check only when nothing runs, in a build that checks", () => {
    expect(canCheck(state())).toBe(true);
    expect(canCheck(state({ phase: "current" }))).toBe(true);
    for (const phase of ["checking", "downloading", "installing"] as const) expect(canCheck(state({ phase }))).toBe(false);
    expect(canCheck(state({ enabled: false }))).toBe(false);
  });
  it("puts the state in words", () => {
    expect(updateStatusText(state({ phase: "current", release: null }), NOW)).toBe("Up to date, checked 3 h ago");
    expect(updateStatusText(state(), NOW)).toBe("Version 0.2.0 is available, checked 3 h ago");
    expect(updateStatusText(state({ phase: "downloading", percent: 10 }), NOW)).toBe("Downloading 0.2.0, 10 %");
    expect(updateStatusText(state({ phase: "idle", release: null, checkedAt: null }), NOW)).toBe("Not checked yet");
    expect(updateStatusText(state({ enabled: false }), NOW)).toMatch(/does not check/);
  });
});

describe("updateDialogModel", () => {
  it("offers Install, Skip and Later when a release can be installed here", () => {
    const m = updateDialogModel(state(), "linux");
    expect(m.title).toBe("Version 0.2.0 is available");
    expect(m.buttons.map((b) => [b.action, b.label])).toEqual([["skip", "Skip this version"], ["later", "Later"], ["download", "Install"]]);
    expect(m.fallback).toBeNull();
    expect(m.band).toBe("Update v0.2.0");
    expect(m.facts).toEqual([
      { label: "Running", value: "v0.1.0" }, { label: "Release", value: "v0.2.0" }, { label: "Released", value: "12 Dec 2026" },
    ]);
    expect(m.notes).toBe(release.notes);
  });
  it("falls back to the commands and the release page when the app cannot install", () => {
    const m = updateDialogModel(state({ canInstall: false, installNote: "Installed from a tarball." }), "linux");
    expect(m.fallback?.note).toBe("Installed from a tarball.");
    expect(m.fallback?.commands?.at(-1)).toBe("sudo apt install ./project-ops_0.2.0_amd64.deb");
    expect(actions(state({ canInstall: false }))).toEqual(["skip", "later", "open-release"]);
    expect(updateDialogModel(state({ canInstall: false }), "darwin").fallback?.commands).toBeNull();
  });
  it("shows the error and the way by hand after a failure, and Install becomes Try again", () => {
    const m = updateDialogModel(state({ error: "The download failed." }), "linux");
    expect(m.error).toBe("The download failed.");
    expect(m.fallback?.commands).not.toBeNull();
    expect(m.buttons.at(-1)).toMatchObject({ action: "download", label: "Try again" });
  });
  it("shows progress while downloading, Restart to update when ready, nothing to press while installing", () => {
    expect(updateDialogModel(state({ phase: "downloading", percent: 42 }), "linux").progress).toBe(42);
    expect(updateDialogModel(state({ phase: "downloading", percent: null }), "linux").progress).toBeNull();
    expect(updateDialogModel(state(), "linux").progress).toBeUndefined();
    expect(updateDialogModel(state({ phase: "ready" }), "linux").buttons.at(-1)).toMatchObject({ action: "install", label: "Restart to update" });
    const installing = updateDialogModel(state({ phase: "installing" }), "linux");
    expect(installing.buttons).toEqual([]);
    expect(installing.status).toMatch(/password prompt/);
  });
  it("says up to date, and offers a check before the first one", () => {
    const current = updateDialogModel(state({ phase: "current", release: null }), "linux");
    expect(current.title).toBe("Project Ops is up to date");
    expect(current.band).toBeNull();
    expect(actions(state({ phase: "current", release: null }))).toEqual(["check", "later"]);
    expect(actions(state({ phase: "idle", release: null }))).toEqual(["later", "check"]);
    expect(actions(state({ phase: "idle", release: null, enabled: false }))).toEqual(["later"]);
  });
  it("drops blank notes", () => {
    expect(updateDialogModel(state({ release: { ...release, notes: "  " } }), "linux").notes).toBeNull();
  });
});

describe("updateToastDue", () => {
  it("announces a found release once per session", () => {
    expect(updateToastDue(state(), "", new Set())).toBe("0.2.0");
    expect(updateToastDue(state(), "", new Set(["0.2.0"]))).toBeNull();
    expect(updateToastText("0.2.0")).toBe("Project Ops 0.2.0 is available");
  });
  it("is quiet for a skipped release, a dev build, or a download already under way", () => {
    expect(updateToastDue(state(), "0.2.0", new Set())).toBeNull();
    expect(updateToastDue(state({ enabled: false }), "", new Set())).toBeNull();
    expect(updateToastDue(state({ phase: "downloading" }), "", new Set())).toBeNull();
    expect(updateToastDue(state({ phase: "current", release: null }), "", new Set())).toBeNull();
  });
});

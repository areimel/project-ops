import { describe, expect, it } from "vitest";
import {
  applyReading, cloudflareRequest, githubRequest, httpErrorText, isAllowedUrl,
  parseCloudflareUsage, parseGithubUsage, usageScheduleHours,
} from "../../electron/features/usageCore";
import { PROVIDER_METERS } from "../../shared/usage/services";

const NOW = Date.UTC(2026, 11, 8, 15, 30);   // 2026-12-08 15:30 UTC

describe("githubRequest", () => {
  it("builds the user path for the current UTC month", () => {
    const r = githubRequest("octo-cat", "user", NOW);
    expect(r.url).toBe("https://api.github.com/users/octo-cat/settings/billing/usage?year=2026&month=12");
    expect(r.method).toBe("GET");
    expect(r.headers.Accept).toBe("application/vnd.github+json");
    expect(r.headers["X-GitHub-Api-Version"]).toBe("2022-11-28");
    expect(r.headers["User-Agent"]).toBe("project-ops");
    expect(Object.keys(r.headers).map((k) => k.toLowerCase())).not.toContain("authorization");
  });
  it("uses the organization path", () => {
    expect(githubRequest("acme", "org", NOW).url).toContain("/organizations/acme/settings/billing/usage");
  });
  it("uses the UTC month at a boundary", () => {
    expect(githubRequest("a", "user", Date.UTC(2026, 0, 1, 0, 0)).url).toContain("year=2026&month=1");
    expect(githubRequest("a", "user", Date.UTC(2025, 11, 31, 23, 59)).url).toContain("year=2025&month=12");
  });
  it("refuses an invalid login", () => {
    for (const bad of ["", "-lead", "a/b", "a b", "a?x=1", "x".repeat(40), "../etc"]) {
      expect(() => githubRequest(bad, "user", NOW)).toThrow();
    }
  });
});

describe("parseGithubUsage", () => {
  const item = (o: object) => ({ date: "2026-12-03T00:00:00Z", product: "Actions", sku: "x", quantity: 10, unitType: "Minutes", ...o });
  it("sums actions minutes in the month", () => {
    expect(parseGithubUsage({ usageItems: [item({}), item({ quantity: 5.5, product: "actions", unitType: "minutes" })] }, NOW)).toBe(15.5);
  });
  it("ignores other products, units and months", () => {
    const json = { usageItems: [
      item({ product: "Packages" }), item({ unitType: "GigabyteHours" }),
      item({ date: "2026-11-30T23:00:00Z" }), item({ date: "2027-01-01T00:00:00Z" }), item({ quantity: 3 }),
    ] };
    expect(parseGithubUsage(json, NOW)).toBe(3);
  });
  it("tolerates missing fields", () => {
    expect(parseGithubUsage({ usageItems: [null, 4, {}, item({ quantity: "9" }), item({ date: undefined, quantity: 2 })] }, NOW)).toBe(2);
    expect(parseGithubUsage({ usageItems: [] }, NOW)).toBe(0);
  });
  it("throws when usageItems is not an array", () => {
    expect(() => parseGithubUsage({}, NOW)).toThrow();
    expect(() => parseGithubUsage({ usageItems: {} }, NOW)).toThrow();
    expect(() => parseGithubUsage(null, NOW)).toThrow();
  });
});

describe("cloudflareRequest", () => {
  const tag = "0123456789abcdef0123456789abcdef";
  it("posts the query for the current UTC day", () => {
    const r = cloudflareRequest(tag, NOW);
    expect(r.url).toBe("https://api.cloudflare.com/client/v4/graphql");
    expect(r.method).toBe("POST");
    const body = JSON.parse(r.body ?? "");
    expect(body.variables).toEqual({ tag, start: "2026-12-08T00:00:00.000Z", end: "2026-12-08T15:30:00.000Z" });
    expect(body.query).toContain("workersInvocationsAdaptive");
  });
  it("starts the day at UTC midnight", () => {
    const body = JSON.parse(cloudflareRequest(tag, Date.UTC(2026, 11, 8, 0, 0)).body ?? "");
    expect(body.variables.start).toBe(body.variables.end);
  });
  it("refuses a bad account id", () => {
    for (const bad of ["", "abc", tag.toUpperCase(), `${tag}0`, "g".repeat(32)]) expect(() => cloudflareRequest(bad, NOW)).toThrow();
  });
});

describe("parseCloudflareUsage", () => {
  const ok = (rows: unknown) => ({ data: { viewer: { accounts: [{ workersInvocationsAdaptive: rows }] } }, errors: null });
  it("sums requests across rows", () => {
    expect(parseCloudflareUsage(ok([{ sum: { requests: 10 } }, { sum: { requests: 5 } }, { sum: {} }]))).toBe(15);
    expect(parseCloudflareUsage(ok([]))).toBe(0);
  });
  it("throws on errors with the first message trimmed", () => {
    const long = "x".repeat(300);
    try { parseCloudflareUsage({ errors: [{ message: long }, { message: "second" }] }); expect.unreachable(); }
    catch (e) { const m = (e as Error).message; expect(m).toContain("x".repeat(150)); expect(m).not.toContain("x".repeat(151)); expect(m).not.toContain("second"); }
  });
  it("throws on bad shapes or no account", () => {
    expect(() => parseCloudflareUsage(null)).toThrow();
    expect(() => parseCloudflareUsage({ data: { viewer: { accounts: [] } } })).toThrow("Account not found.");
    expect(() => parseCloudflareUsage({ data: {} })).toThrow();
  });
});

describe("httpErrorText", () => {
  it("maps statuses", () => {
    expect(httpErrorText("GitHub", 401)).toBe("Token rejected: check it has the right permissions.");
    expect(httpErrorText("GitHub", 403)).toBe("Token rejected: check it has the right permissions.");
    expect(httpErrorText("GitHub", 404)).toBe("Account not found.");
    expect(httpErrorText("GitHub", 429)).toBe("Rate limited; try again later.");
    expect(httpErrorText("Cloudflare", 503)).toBe("Cloudflare is not answering right now.");
    expect(httpErrorText("GitHub", 418)).toBe("Request failed (HTTP 418).");
  });
});

describe("isAllowedUrl", () => {
  it("accepts the two hosts over https", () => {
    expect(isAllowedUrl("https://api.github.com/users/a/settings/billing/usage?year=2026")).toBe(true);
    expect(isAllowedUrl("https://api.cloudflare.com/client/v4/graphql")).toBe(true);
  });
  it("refuses everything else", () => {
    for (const u of [
      "http://api.github.com/x", "https://github.com/x", "https://api.github.com.evil.com/x", "https://evil.com/api.github.com",
      "https://user:pw@api.github.com/x", "https://user@api.github.com/x", "https://api.github.com:8443/x",
      "https://xapi.github.com/", "ftp://api.github.com/", "not a url", "",
    ]) expect(isAllowedUrl(u), u).toBe(false);
  });
});

describe("applyReading", () => {
  it("sets used and fetchedAt for that key only", () => {
    const meters = [...PROVIDER_METERS.github, { ...PROVIDER_METERS.cloudflare[0] }];
    const out = applyReading(meters, "actions-minutes", 42, NOW);
    expect(out[0]).toMatchObject({ used: 42, fetchedAt: NOW, limit: 2000 });
    expect(out[1]).toEqual(meters[1]);
    expect(meters[0].used).toBeNull();
  });
});

describe("usageScheduleHours", () => {
  it("is the setting while usage and Resources are on", () => {
    expect(usageScheduleHours({ usageRefreshHours: 6, features: {} })).toBe(6);
  });
  it("is 0 while usage is off", () => {
    expect(usageScheduleHours({ usageRefreshHours: 6, features: { usage: false } })).toBe(0);
  });
  it("is 0 while Resources is off (the dependency)", () => {
    expect(usageScheduleHours({ usageRefreshHours: 6, features: { resources: false } })).toBe(0);
  });
  it("is 0 when the setting is off", () => {
    expect(usageScheduleHours({ usageRefreshHours: 0, features: {} })).toBe(0);
  });
});

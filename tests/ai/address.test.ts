import { describe, expect, it } from "vitest";
import { AI_ADDRESS_MESSAGES, AI_MAX_URL, aiAddressProblem, aiHost, aiOrigin, aiOriginChanged, healAiAddress, isLocalAiHost } from "../../shared/ai/address";

describe("aiAddressProblem", () => {
  it.each([
    "http://homelab:8000/v1", "http://100.77.124.122:8000", "http://192.168.1.5", "http://localhost:11434/v1",
    "http://[::1]:8000", "http://box.tail1234.ts.net/v1", "https://openrouter.ai/api/v1",
  ])("takes %s", (url) => expect(aiAddressProblem(url)).toBeNull());

  it("refuses plain http on the internet", () => {
    expect(aiAddressProblem("http://example.com")).toBe(AI_ADDRESS_MESSAGES.clear);
    expect(aiAddressProblem("http://8.8.8.8/v1")).toBe(AI_ADDRESS_MESSAGES.clear);
  });

  it("refuses credentials, other schemes, junk and long addresses", () => {
    expect(aiAddressProblem("https://a:b@example.com")).toBe(AI_ADDRESS_MESSAGES.credentials);
    expect(aiAddressProblem("ftp://homelab/v1")).toBe(AI_ADDRESS_MESSAGES.scheme);
    expect(aiAddressProblem("not a url")).toBe(AI_ADDRESS_MESSAGES.invalid);
    expect(aiAddressProblem("  ")).toBe(AI_ADDRESS_MESSAGES.empty);
    expect(aiAddressProblem(7)).toBe(AI_ADDRESS_MESSAGES.empty);
    expect(aiAddressProblem(`https://example.com/${"a".repeat(AI_MAX_URL)}`)).toBe(AI_ADDRESS_MESSAGES.long);
  });

  it("knows a local host", () => {
    expect(isLocalAiHost("172.20.0.1")).toBe(true);
    expect(isLocalAiHost("172.32.0.1")).toBe(false);
    expect(isLocalAiHost("example.com")).toBe(false);
  });
});

describe("healAiAddress", () => {
  it("strips the trailing slash, query and fragment", () => {
    expect(healAiAddress(" http://homelab:8000/v1/?a=1#b ")).toBe("http://homelab:8000/v1");
    expect(healAiAddress("https://openrouter.ai/")).toBe("https://openrouter.ai");
    expect(healAiAddress("http://example.com")).toBeNull();
    expect(aiHost("http://homelab:8000/v1")).toBe("homelab:8000");
    expect(aiHost("nope")).toBe("");
  });
});

describe("aiOrigin", () => {
  it("is the scheme, host and port", () => {
    expect(aiOrigin("http://homelab:8000/v1")).toBe("http://homelab:8000");
    expect(aiOrigin("")).toBe("");
    expect(aiOrigin("nope")).toBe("");
  });

  it("changes with the host, port or scheme, not with the path", () => {
    const before = "http://homelab:8000/v1";
    expect(aiOriginChanged(before, "http://homelab:8000/other")).toBe(false);
    expect(aiOriginChanged(before, "http://elsewhere:8000/v1")).toBe(true);
    expect(aiOriginChanged(before, "http://homelab:8001/v1")).toBe(true);
    expect(aiOriginChanged(before, "https://homelab:8000/v1")).toBe(true);
    expect(aiOriginChanged("", before)).toBe(true);
    expect(aiOriginChanged(before, "")).toBe(true);
    expect(aiOriginChanged("", "")).toBe(false);
  });
});

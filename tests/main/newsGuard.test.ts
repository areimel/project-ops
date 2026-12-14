import { describe, expect, it } from "vitest";
import {
  NEWS_FETCH_TIMEOUT_MS, NEWS_MAX_BODY_BYTES, NEWS_MAX_REDIRECTS, PRIVATE_TEXT, REDIRECT_TEXT, checkNewsUrl,
  fetchFailureText, fixtureName, isPublicAddress, newsHeaders, newsHost, newsHttpErrorText,
} from "../../electron/features/news/newsGuard";

const NUMERIC = "Use the site's name, not a numeric address.";

describe("checkNewsUrl", () => {
  it("allows ordinary https addresses", () => {
    for (const url of [
      "https://www.githubstatus.com/api/v2/incidents.json",
      "https://nodejs.org/en/feed/releases.xml",
      "https://example.com/",
      "https://a.b.c.example.org/feed?x=1#top",
      "https://NODEJS.ORG/feed",
      "https://bücher.de/feed",           // IDN: URL gives xn--bcher-kva.de
      "https://xn--bcher-kva.de/feed",
      "https://my-site.co.uk/rss",
      "https://localhost.example.com/",   // only the ending counts
      "https://nodejs.org:443/feed",      // the default port is normalised away
      "https://nodejs.org./feed",         // a trailing dot on a public name is the same name
    ]) expect(checkNewsUrl(url), url).toBeNull();
  });

  it("refuses what does not parse or is empty", () => {
    expect(checkNewsUrl("")).toBe("Enter a web address.");
    expect(checkNewsUrl("not a url")).toBe("That is not a web address.");
    expect(checkNewsUrl("https://")).toBe("That is not a web address.");
    expect(checkNewsUrl(undefined as unknown as string)).toBe("Enter a web address.");
  });

  it("refuses other schemes", () => {
    for (const url of ["http://nodejs.org/", "ftp://nodejs.org/", "file:///etc/passwd", "javascript:alert(1)", "data:text/plain,x", "ws://nodejs.org/"]) {
      expect(checkNewsUrl(url), url).toBe("Only https addresses can be used.");
    }
  });

  it("refuses credentials", () => {
    expect(checkNewsUrl("https://user@nodejs.org/")).toBe("The address must not contain a user name or password.");
    expect(checkNewsUrl("https://user:pw@nodejs.org/")).toBe("The address must not contain a user name or password.");
    expect(checkNewsUrl("https://:pw@nodejs.org/")).toBe("The address must not contain a user name or password.");
  });

  it("refuses a port other than the default", () => {
    expect(checkNewsUrl("https://nodejs.org:8443/")).toBe("The address must not name a port.");
    expect(checkNewsUrl("https://nodejs.org:80/")).toBe("The address must not name a port.");
    expect(checkNewsUrl("https://nodejs.org:1/")).toBe("The address must not name a port.");
  });

  it("refuses an address over 2048 characters", () => {
    const base = "https://nodejs.org/";
    expect(checkNewsUrl(base + "a".repeat(2048 - base.length))).toBeNull();
    expect(checkNewsUrl(base + "a".repeat(2049 - base.length))).toBe("That address is too long.");
    // percent-encoding can grow the address past the limit
    expect(checkNewsUrl(base + " ".repeat(1000) + "x")).toBe("That address is too long.");
  });

  it("refuses IPv4 literals in every form URL accepts", () => {
    for (const url of [
      "https://127.0.0.1/", "https://8.8.8.8/", "https://2130706433/", "https://0x7f000001/", "https://0x7f.1/",
      "https://0177.0.0.1/", "https://127.1/", "https://017700000001/", "https://1.1.1.1./", "https://0/",
    ]) expect(checkNewsUrl(url), url).toBe(NUMERIC);
  });

  it("refuses IPv6 literals", () => {
    for (const url of ["https://[::1]/", "https://[2606:4700::1111]/", "https://[::ffff:127.0.0.1]/", "https://[fe80::1]/", "https://[::]/"]) {
      expect(checkNewsUrl(url), url).toBe(NUMERIC);
    }
  });

  it("refuses localhost, single-label and local names, with or without a trailing dot or capitals", () => {
    for (const url of [
      "https://localhost/", "https://LOCALHOST/", "https://localhost./", "https://localhost../", "https://app.localhost/",
      "https://a.b.localhost./", "https://router/", "https://router./", "https://printer.local/", "https://NAS.Local./",
      "https://db.internal/", "https://box.lan/", "https://pi.home/", "https://pi.home.arpa/", "https://1.0.0.127.in-addr.arpa/",
      "https://wiki.corp/", "https://portal.intranet/", "https://x.test/", "https://x.invalid/", "https://x.example/",
      "https://x.localdomain/", "https://x.private/", "https://x.onion/",
    ]) expect(checkNewsUrl(url), url).toBe(PRIVATE_TEXT);
  });

  it("does not mistake a public name that merely contains a reserved word", () => {
    for (const url of ["https://local.com/", "https://internal.io/", "https://lan.dev/", "https://test.org/", "https://home.blog/", "https://corp.example.com/"]) {
      expect(checkNewsUrl(url), url).toBeNull();
    }
  });
});

describe("newsHost", () => {
  it("gives the host only", () => {
    expect(newsHost("https://nodejs.org/en/feed/releases.xml?token=secret")).toBe("nodejs.org");
    expect(newsHost("nope")).toBe("");
  });
});

describe("isPublicAddress (IPv4)", () => {
  const refused: [string, string, string][] = [
    // [inside first, inside last, just outside (public)]
    ["0.0.0.0", "0.255.255.255", "1.0.0.0"],
    ["10.0.0.0", "10.255.255.255", "11.0.0.0"],
    ["100.64.0.0", "100.127.255.255", "100.128.0.0"],
    ["127.0.0.0", "127.255.255.255", "128.0.0.0"],
    ["169.254.0.0", "169.254.255.255", "169.255.0.0"],
    ["172.16.0.0", "172.31.255.255", "172.32.0.0"],
    ["192.0.0.0", "192.0.0.255", "192.0.1.0"],
    ["192.0.2.0", "192.0.2.255", "192.0.3.0"],
    ["192.168.0.0", "192.168.255.255", "192.169.0.0"],
    ["198.18.0.0", "198.19.255.255", "198.20.0.0"],
    ["198.51.100.0", "198.51.100.255", "198.51.101.0"],
    ["203.0.113.0", "203.0.113.255", "203.0.114.0"],
    ["224.0.0.0", "239.255.255.255", "223.255.255.255"],
  ];
  it.each(refused)("refuses %s to %s, allows %s", (first, last, outside) => {
    expect(isPublicAddress(first)).toBe(false);
    expect(isPublicAddress(last)).toBe(false);
    expect(isPublicAddress(outside)).toBe(true);
  });

  it("checks the low neighbours too", () => {
    expect(isPublicAddress("9.255.255.255")).toBe(true);
    expect(isPublicAddress("100.63.255.255")).toBe(true);
    expect(isPublicAddress("126.255.255.255")).toBe(true);
    expect(isPublicAddress("169.253.255.255")).toBe(true);
    expect(isPublicAddress("172.15.255.255")).toBe(true);
    expect(isPublicAddress("192.167.255.255")).toBe(true);
    expect(isPublicAddress("198.17.255.255")).toBe(true);
    expect(isPublicAddress("198.51.99.255")).toBe(true);
    expect(isPublicAddress("203.0.112.255")).toBe(true);
  });

  it("refuses 240/4 and the broadcast address", () => {
    expect(isPublicAddress("240.0.0.0")).toBe(false);
    expect(isPublicAddress("250.1.2.3")).toBe(false);
    expect(isPublicAddress("255.255.255.255")).toBe(false);
  });

  it("allows ordinary public addresses", () => {
    for (const ip of ["8.8.8.8", "1.1.1.1", "140.82.112.3", "104.16.0.1", "185.199.108.153"]) expect(isPublicAddress(ip), ip).toBe(true);
  });

  it("refuses anything unparsable", () => {
    for (const ip of ["", "1.2.3", "1.2.3.4.5", "256.1.1.1", "01.2.3.4", "1.2.3.-4", " 8.8.8.8", "8.8.8.8 ", "0x8.8.8.8", "a.b.c.d", "example.com"]) {
      expect(isPublicAddress(ip), ip).toBe(false);
    }
    expect(isPublicAddress(undefined as unknown as string)).toBe(false);
  });
});

describe("isPublicAddress (IPv6)", () => {
  it("refuses unspecified, loopback, unique-local, link-local and multicast", () => {
    for (const ip of [
      "::", "::1", "0:0:0:0:0:0:0:1", "fc00::", "fd12:3456::1", "fdff:ffff:ffff:ffff:ffff:ffff:ffff:ffff",
      "fe80::", "fe80::1", "febf:ffff::1", "ff00::", "ff02::1", "FF05::2",
    ]) expect(isPublicAddress(ip), ip).toBe(false);
  });

  it("refuses documentation, Teredo and other special ranges", () => {
    for (const ip of ["2001:db8::", "2001:db8:ffff::1", "2001::1", "2001:0:4136:e378::1", "3fff::1", "100::1", "64:ff9b:1::1"]) {
      expect(isPublicAddress(ip), ip).toBe(false);
    }
  });

  it("allows global unicast, including just outside the refused ranges", () => {
    for (const ip of ["2606:4700:4700::1111", "2a00:1450:4001:82a::200e", "2001:4860:4860::8888", "2001:db9::1", "2001:200::1", "3fff:1000::1", "2620:fe::fe"]) {
      expect(isPublicAddress(ip), ip).toBe(true);
    }
  });

  it("judges IPv4-mapped and NAT64 addresses by the embedded IPv4", () => {
    expect(isPublicAddress("::ffff:127.0.0.1")).toBe(false);
    expect(isPublicAddress("::ffff:10.1.2.3")).toBe(false);
    expect(isPublicAddress("::ffff:192.168.1.1")).toBe(false);
    expect(isPublicAddress("::ffff:7f00:1")).toBe(false);
    expect(isPublicAddress("0:0:0:0:0:ffff:7f00:0001")).toBe(false);
    expect(isPublicAddress("::ffff:8.8.8.8")).toBe(true);
    expect(isPublicAddress("::FFFF:808:808")).toBe(true);
    expect(isPublicAddress("64:ff9b::127.0.0.1")).toBe(false);
    expect(isPublicAddress("64:ff9b::a00:1")).toBe(false);
    expect(isPublicAddress("64:ff9b::8.8.8.8")).toBe(true);
  });

  it("refuses IPv4-compatible and 6to4 of a private address", () => {
    expect(isPublicAddress("::127.0.0.1")).toBe(false);
    expect(isPublicAddress("::8.8.8.8")).toBe(false);
    expect(isPublicAddress("2002:7f00:1::1")).toBe(false);
    expect(isPublicAddress("2002:c0a8:101::1")).toBe(false);
    expect(isPublicAddress("2002:808:808::1")).toBe(true);
  });

  it("refuses anything unparsable", () => {
    for (const ip of [
      "fe80::1%eth0", "[::1]", ":::", "1::2::3", "1:2:3:4:5:6:7:8:9", "1:2:3:4:5:6:7", "12345::1", "g::1",
      "2606:4700::1111 ", "::ffff:999.0.0.1", "1:2:3:4::5:6:7:8", "::ffff:1.2.3",
    ]) expect(isPublicAddress(ip), ip).toBe(false);
  });

  it("accepts full forms", () => {
    expect(isPublicAddress("2606:4700:4700:0000:0000:0000:0000:1111")).toBe(true);
    expect(isPublicAddress("1:2:3:4:5:6:7:8")).toBe(false);   // 0001::/16 is not global unicast
    expect(isPublicAddress("2606:1:2:3:4:5:6:7")).toBe(true);
    expect(isPublicAddress("2606::1.2.3.4")).toBe(true);
  });
});

describe("newsHttpErrorText", () => {
  it("names the common answers", () => {
    expect(newsHttpErrorText(401)).toBe("The site refused the request.");
    expect(newsHttpErrorText(403)).toBe("The site refused the request.");
    expect(newsHttpErrorText(404)).toBe("Nothing was found at that address.");
    expect(newsHttpErrorText(429)).toMatch(/limiting requests/);
    expect(newsHttpErrorText(500)).toBe("The site is not answering right now.");
    expect(newsHttpErrorText(503)).toBe("The site is not answering right now.");
    expect(newsHttpErrorText(599)).toBe("The site is not answering right now.");
    expect(newsHttpErrorText(400)).toBe("Request failed (HTTP 400).");
    expect(newsHttpErrorText(410)).toBe("Request failed (HTTP 410).");
  });
});

describe("fetchFailureText", () => {
  it("turns Electron's redirect refusal into the redirect sentence", () => {
    expect(fetchFailureText("Attempted to redirect, but redirect policy was 'error'", "nodejs.org")).toBe(REDIRECT_TEXT);
    expect(fetchFailureText("Redirect was cancelled", "nodejs.org")).toBe(REDIRECT_TEXT);
  });
  it("otherwise says the host could not be reached", () => {
    expect(fetchFailureText("net::ERR_CONNECTION_REFUSED", "nodejs.org")).toBe("Could not reach nodejs.org.");
  });
});

describe("newsHeaders", () => {
  it("drops credentials and the host, whatever the case", () => {
    expect(newsHeaders({
      Accept: "application/json", "User-Agent": "project-ops", Authorization: "Bearer x", COOKIE: "a=b",
      "proxy-authorization": "Basic x", Host: "127.0.0.1",
    })).toEqual({ Accept: "application/json", "User-Agent": "project-ops" });
  });
});

describe("fixtureName", () => {
  it("joins host and path with underscores", () => {
    expect(fixtureName("https://www.githubstatus.com/api/v2/incidents.json")).toBe("www.githubstatus.com_api_v2_incidents.json");
    expect(fixtureName("https://nodejs.org/en/feed/releases.xml")).toBe("nodejs.org_en_feed_releases.xml");
    expect(fixtureName("https://example.com/")).toBe("example.com");
    expect(fixtureName("https://example.com")).toBe("example.com");
    expect(fixtureName("https://example.com/feed/")).toBe("example.com_feed");
  });
  it("ignores the query and hash, and lowers the host", () => {
    expect(fixtureName("https://Example.COM/feed.xml?page=2&x=/y#top")).toBe("example.com_feed.xml");
  });
  it("never yields a path separator or a parent step", () => {
    expect(fixtureName("https://example.com/a/../../../etc/passwd")).toBe("example.com_etc_passwd");
    expect(fixtureName("https://example.com/%2e%2e/%2E%2E/x")).toBe("example.com_x");
    expect(fixtureName("https://example.com/a%2Fb")).toBe("example.com_a%2Fb");
    expect(fixtureName("https://example.com/a\\..\\b")).toBe("example.com_b");
    for (const url of ["https://example.com/a/../../../etc/passwd", "https://example.com/%2e%2e/x", "https://example.com/a\\b"]) {
      expect(fixtureName(url)).not.toMatch(/[/\\]/);
    }
  });
  it("is empty for an address that does not parse", () => {
    expect(fixtureName("nope")).toBe("");
  });
});

describe("constants", () => {
  it("match the design", () => {
    expect(NEWS_MAX_BODY_BYTES).toBe(2_000_000);
    expect(NEWS_FETCH_TIMEOUT_MS).toBe(15_000);
    expect(NEWS_MAX_REDIRECTS).toBe(3);
  });
});

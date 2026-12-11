import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/db", async () => ({ prisma: (await import("../support/fakePrisma")).prisma }));

import { config, proxy } from "@/proxy";
import { resetRegistryCache } from "@/embed/registry";
import { failOnce, resetDb, seedKey } from "../support/fakePrisma";

async function csp(path: string): Promise<string> {
  const response = await proxy(new NextRequest(`https://widget.example${path}`));
  return response.headers.get("content-security-policy") ?? "";
}

beforeEach(() => {
  resetDb();
  resetRegistryCache();
  seedKey({ allowedOrigins: ["https://acme.example", "https://*.acme.example"] });
  seedKey({ key: "pk_dre_off", name: "Disabled", enabled: false, allowedOrigins: ["https://off.example"] });
  vi.stubEnv("NODE_ENV", "production");
});

afterEach(() => {
  resetDb();
  resetRegistryCache();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("frame-ancestors", () => {
  it("names a known key's allowed origins", async () => {
    await expect(csp("/embed/pk_dre_7f3a91c4")).resolves.toBe(
      "frame-ancestors https://acme.example https://*.acme.example",
    );
  });

  it.each([
    ["unknown", "/embed/pk_nope"],
    ["disabled", "/embed/pk_dre_off"],
    ["missing", "/embed/"],
  ])("refuses framing for a %s key", async (_label, path) => {
    await expect(csp(path)).resolves.toBe("frame-ancestors 'none'");
  });


  it("never sets X-Frame-Options, which cannot express an allowlist", async () => {
    const response = await proxy(new NextRequest("https://widget.example/embed/pk_dre_7f3a91c4"));
    expect(response.headers.get("x-frame-options")).toBeNull();
  });

  it("fails closed when the database is unreachable", async () => {
    failOnce(new Error("connection refused"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(csp("/embed/pk_dre_7f3a91c4")).resolves.toBe("frame-ancestors 'none'");
  });

  it("never widens to a wildcard", async () => {
    for (const path of ["/embed/pk_dre_7f3a91c4", "/embed/pk_nope", "/embed/x"]) {
      await expect(csp(path)).resolves.not.toContain("frame-ancestors *");
    }
  });

  it("adds localhost only outside production", async () => {
    vi.stubEnv("NODE_ENV", "development");
    await expect(csp("/embed/pk_dre_7f3a91c4")).resolves.toContain("http://localhost:*");
  });
});

describe("the lounge", () => {
  it("is in the proxy's matcher, so it gets a frame-ancestors header at all", () => {
    expect(config.matcher).toContain("/lounge/:path*");
  });

  it("names the same allowed origins as the key's embed", async () => {
    await expect(csp("/lounge/pk_dre_7f3a91c4")).resolves.toBe(
      "frame-ancestors https://acme.example https://*.acme.example",
    );
  });

  it.each([
    ["unknown", "/lounge/pk_nope"],
    ["disabled", "/lounge/pk_dre_off"],
    ["missing", "/lounge/"],
  ])("refuses framing for a %s key", async (_label, path) => {
    await expect(csp(path)).resolves.toBe("frame-ancestors 'none'");
  });

  it("never sets X-Frame-Options", async () => {
    const response = await proxy(new NextRequest("https://widget.example/lounge/pk_dre_7f3a91c4"));
    expect(response.headers.get("x-frame-options")).toBeNull();
    expect(response.status).toBe(200);
  });

  it("adds localhost only outside production", async () => {
    await expect(csp("/lounge/pk_dre_7f3a91c4")).resolves.not.toContain("localhost");
    vi.stubEnv("NODE_ENV", "development");
    await expect(csp("/lounge/pk_dre_7f3a91c4")).resolves.toContain("http://localhost:*");
  });
});

describe("the host's own page", () => {
  it("answers 401, with a status code and not just a message", async () => {
    const response = await proxy(new NextRequest("https://widget.example/"));

    // A 200 saying "unauthorized" lies to everything that reads status codes.
    expect(response.status).toBe(401);
    expect(await response.text()).toContain("You are unauthorized to access");
  });

  it("is not framable either", async () => {
    const response = await proxy(new NextRequest("https://widget.example/"));
    expect(response.headers.get("content-security-policy")).toBe("frame-ancestors 'none'");
  });

  it("is not cached", async () => {
    const response = await proxy(new NextRequest("https://widget.example/"));
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("leaves the embed route alone", async () => {
    const response = await proxy(new NextRequest("https://widget.example/embed/pk_dre_7f3a91c4"));
    expect(response.status).toBe(200);
  });
});

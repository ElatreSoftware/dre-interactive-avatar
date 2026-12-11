import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => ({ prisma: (await import("../support/fakePrisma")).prisma }));

import { verifyGrant } from "@/embed/grant";
import { resetRegistryCache } from "@/embed/registry";
import { resolveEmbed } from "@/embed/resolveEmbed";
import { resetDb, seedKey } from "../support/fakePrisma";

const SECRET = "s".repeat(32);
const KEY = "pk_dre_7f3a91c4";

function headers(values: Record<string, string>): { get(name: string): string | null } {
  const lower = Object.fromEntries(Object.entries(values).map(([k, v]) => [k.toLowerCase(), v]));
  return { get: (name) => lower[name.toLowerCase()] ?? null };
}

const FRAMED = { "sec-fetch-dest": "iframe", host: "avatar.dr-e.com", "x-forwarded-proto": "https" };

beforeEach(() => {
  resetDb();
  resetRegistryCache();
  vi.stubEnv("EMBED_GRANT_SECRET", SECRET);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  resetDb();
  resetRegistryCache();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("resolveEmbed", () => {
  it("issues a grant for an allowed parent claimed with ?o=", async () => {
    seedKey({ dynamicVariables: { brand: "Acme" } });

    const result = await resolveEmbed({
      embedKey: KEY,
      claimedOrigin: "https://acme.example/some/page",
      headers: headers(FRAMED),
    });

    expect(result).not.toBeNull();
    expect(result!.record).toMatchObject({ key: KEY, avatarId: "avatar-acme" });
    expect(result!.record.dynamicVariables).toEqual({ brand: "Acme" });
    expect(result!.parentOrigin).toBe("https://acme.example");

    const verified = verifyGrant(result!.grant, SECRET);
    expect(verified).toMatchObject({
      ok: true,
      payload: { embedKey: KEY, parentOrigin: "https://acme.example" },
    });
  });

  it("falls back to the Referer when nothing is claimed", async () => {
    seedKey();
    const result = await resolveEmbed({
      embedKey: KEY,
      headers: headers({ ...FRAMED, referer: "https://acme.example/pricing" }),
    });
    expect(result?.parentOrigin).toBe("https://acme.example");
  });

  it("prefers the claim over the Referer", async () => {
    seedKey({ allowedOrigins: ["https://acme.example", "https://other.example"] });
    const result = await resolveEmbed({
      embedKey: KEY,
      claimedOrigin: "https://other.example",
      headers: headers({ ...FRAMED, referer: "https://acme.example/" }),
    });
    expect(result?.parentOrigin).toBe("https://other.example");
  });

  it("treats its own origin as the parent when neither is given", async () => {
    seedKey({ allowedOrigins: ["https://avatar.dr-e.com"] });
    const result = await resolveEmbed({ embedKey: KEY, headers: headers(FRAMED) });
    expect(result?.parentOrigin).toBe("https://avatar.dr-e.com");
  });

  it.each([
    ["an unknown key", "pk_nope", {}],
    ["a disabled key", KEY, { enabled: false }],
    ["an expired key", KEY, { expiresAt: new Date(Date.now() - 1000) }],
  ])("refuses %s", async (_label, embedKey, overrides) => {
    seedKey(overrides);
    await expect(
      resolveEmbed({ embedKey, claimedOrigin: "https://acme.example", headers: headers(FRAMED) }),
    ).resolves.toBeNull();
  });

  it("refuses a document typed into the address bar", async () => {
    seedKey();
    await expect(
      resolveEmbed({
        embedKey: KEY,
        claimedOrigin: "https://acme.example",
        headers: headers({ ...FRAMED, "sec-fetch-dest": "document" }),
      }),
    ).resolves.toBeNull();
  });

  it("refuses a parent the key does not allow, and says why in the log", async () => {
    seedKey();
    const result = await resolveEmbed({
      embedKey: KEY,
      claimedOrigin: "https://evil.example",
      headers: headers(FRAMED),
    });
    expect(result).toBeNull();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('refused "https://evil.example"'));
  });

  it("names the surface in the refusal log", async () => {
    seedKey();
    await resolveEmbed({
      embedKey: KEY,
      claimedOrigin: "https://evil.example",
      headers: headers(FRAMED),
      surface: "lounge",
    });
    expect(console.warn).toHaveBeenCalledWith(expect.stringMatching(/^\[lounge\]/));
  });

  it("ignores a claim that is not an origin and uses the Referer", async () => {
    seedKey();
    const result = await resolveEmbed({
      embedKey: KEY,
      claimedOrigin: "not a url",
      headers: headers({ ...FRAMED, referer: "https://acme.example/x" }),
    });
    expect(result?.parentOrigin).toBe("https://acme.example");
  });
});

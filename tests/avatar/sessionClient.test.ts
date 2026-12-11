import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SessionTokenError, fetchSessionCredentials } from "@/avatar/sessionClient";
import type { AvatarConfig } from "@/avatar";

const config: AvatarConfig = { avatarId: "avatar-1" };

beforeEach(() => vi.stubGlobal("fetch", vi.fn()));
afterEach(() => vi.unstubAllGlobals());

function respond(status: number, payload: unknown) {
  vi.mocked(fetch).mockResolvedValue(
    new Response(JSON.stringify(payload), {
      status,
      headers: { "content-type": "application/json" },
    }),
  );
}

describe("fetchSessionCredentials", () => {
  it("returns the credentials from the default endpoint", async () => {
    respond(200, { sessionId: "s", sessionToken: "t" });
    await expect(fetchSessionCredentials(config)).resolves.toEqual({
      sessionId: "s",
      sessionToken: "t",
    });
    expect(vi.mocked(fetch).mock.calls[0]?.[0]).toBe("/api/avatar/session");
  });

  it("honours a custom endpoint and forwards config", async () => {
    respond(200, { sessionId: "s", sessionToken: "t" });
    await fetchSessionCredentials({
      ...config,
      sessionEndpoint: "/custom",
      isSandbox: true,
      dynamicVariables: { tier: "pro" },
    });

    const [url, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/custom");
    expect(JSON.parse(init.body as string)).toEqual({
      avatarId: "avatar-1",
      isSandbox: true,
      dynamicVariables: { tier: "pro" },
    });
  });

  it("throws on a non-OK response", async () => {
    respond(500, { error: "nope" });
    await expect(fetchSessionCredentials(config)).rejects.toBeInstanceOf(SessionTokenError);
  });

  it("throws on a malformed payload", async () => {
    respond(200, { sessionId: "s" });
    await expect(fetchSessionCredentials(config)).rejects.toBeInstanceOf(SessionTokenError);
    respond(200, null);
    await expect(fetchSessionCredentials(config)).rejects.toBeInstanceOf(SessionTokenError);
  });
});

describe("an expired grant", () => {
  it("is renewed once and the session asked for again, and the renewal is kept", async () => {
    const { fetchSessionCredentials, resetRenewedGrants } = await import("@/avatar/sessionClient");
    resetRenewedGrants();
    const seen: string[] = [];
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
      const grant = (init.headers as Record<string, string>)["x-embed-grant"] ?? "";
      seen.push(`${url} ${grant}`);
      if (url === "/api/embed/grant") return new Response(JSON.stringify({ grant: "g-fresh" }), { status: 200 });
      if (grant === "g-old") return new Response("{}", { status: 403 });
      return new Response(JSON.stringify({ sessionId: "s", sessionToken: "t" }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchSessionCredentials({ avatarId: "a", grant: "g-old" })).resolves.toEqual({ sessionId: "s", sessionToken: "t" });
    await fetchSessionCredentials({ avatarId: "a", grant: "g-old" });
    expect(seen).toEqual([
      "/api/avatar/session g-old",
      "/api/embed/grant g-old",
      "/api/avatar/session g-fresh",
      "/api/avatar/session g-fresh",
    ]);
    vi.unstubAllGlobals();
  });
});

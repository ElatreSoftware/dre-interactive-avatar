import { GRANT_HEADER } from "@/embed/grantHeader";
import type { AvatarConfig, SessionCredentials } from "./types";

export const DEFAULT_SESSION_ENDPOINT = "/api/avatar/session";

/** Thrown when the session route refuses or fails. */
export class SessionTokenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SessionTokenError";
  }
}

export const DEFAULT_GRANT_RENEW_ENDPOINT = "/api/embed/grant";

/**
 * The newest grant for each grant the page was served with. A grant lives ten
 * minutes and the widget can stay on a page for hours (it is kept across the
 * host's page changes), so an expired one is renewed (api/embed/grant) and the
 * renewal is used from then on.
 */
const renewedGrants = new Map<string, string>();

async function renewGrant(grant: string, signal?: AbortSignal): Promise<string | null> {
  try {
    const response = await fetch(DEFAULT_GRANT_RENEW_ENDPOINT, {
      method: "POST",
      headers: { [GRANT_HEADER]: grant },
      signal,
    });
    if (!response.ok) return null;
    const payload: unknown = await response.json().catch(() => null);
    const fresh = (payload as Record<string, unknown> | null)?.grant;
    return typeof fresh === "string" && fresh ? fresh : null;
  } catch {
    return null;
  }
}

/** The newest grant for the one the page was served with: itself until it has been renewed. */
export function currentGrant(served: string | undefined): string | undefined {
  return served ? (renewedGrants.get(served) ?? served) : undefined;
}

/** Test helper: forget renewed grants. */
export function resetRenewedGrants(): void {
  renewedGrants.clear();
}

/**
 * Asks our own backend for a session token. Deliberately thin: the server
 * holds every secret, so there is nothing to configure here. A refusal with a
 * grant is retried once with a renewed grant (it has most likely expired).
 */
export async function fetchSessionCredentials(
  config: AvatarConfig,
  signal?: AbortSignal,
): Promise<SessionCredentials> {
  const endpoint = config.sessionEndpoint ?? DEFAULT_SESSION_ENDPOINT;
  const served = config.grant;
  let grant = served ? (renewedGrants.get(served) ?? served) : undefined;

  const request = (withGrant: string | undefined) =>
    fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        // Absent only for a host app that has not adopted embed grants.
        ...(withGrant ? { [GRANT_HEADER]: withGrant } : {}),
      },
      body: JSON.stringify({
        avatarId: config.avatarId,
        isSandbox: config.isSandbox ?? false,
        ...(config.embedKey ? { embedKey: config.embedKey } : {}),
        ...(config.dynamicVariables ? { dynamicVariables: config.dynamicVariables } : {}),
      }),
      signal,
    });

  let response = await request(grant);
  if (response.status === 403 && served && grant) {
    const fresh = await renewGrant(grant, signal);
    if (fresh) {
      renewedGrants.set(served, fresh);
      grant = fresh;
      response = await request(grant);
    }
  }

  if (!response.ok) {
    throw new SessionTokenError(`Session token request failed (${response.status})`);
  }

  const payload: unknown = await response.json().catch(() => null);
  if (
    typeof payload !== "object" ||
    payload === null ||
    typeof (payload as Record<string, unknown>).sessionToken !== "string" ||
    typeof (payload as Record<string, unknown>).sessionId !== "string"
  ) {
    throw new SessionTokenError("Session token response was malformed");
  }

  const { sessionId, sessionToken } = payload as SessionCredentials;
  return { sessionId, sessionToken };
}

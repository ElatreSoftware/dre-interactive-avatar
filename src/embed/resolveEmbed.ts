import { signGrant } from "./grant";
import { mayBeFramed } from "./framing";
import { parseOrigin, serializeOrigin } from "./originMatch";
import { embedOriginAllowed, findEmbedKey, type EmbedKeyRecord } from "./registry";
import { originFromHeaders, type HeaderReader } from "./requestOrigin";
import { getGrantSecret } from "@/lib/env";

/**
 * Everything a framed document needs to decide before it renders a call: is
 * the key usable, was this asked for by a frame, which parent framed it, may
 * that parent use the key — and, if all that holds, the grant that
 * `/api/avatar/session` will demand.
 *
 * Shared by `/embed/[embedKey]` (the bubble) and `/lounge/[embedKey]` (the
 * full-frame page) so the two can never disagree about who gets in.
 *
 * Framing itself is enforced by the `frame-ancestors` header the proxy sets;
 * this is the second check, and the one that ties the grant to an origin.
 */

export type EmbedSurface = "embed" | "lounge";

export interface ResolveEmbedInput {
  embedKey: string;
  /** What the loader passed as `?o=`. Untrusted; must still pass the allowlist. */
  claimedOrigin?: string;
  headers: HeaderReader;
  /** Only labels the log line, so a refusal says which route refused. */
  surface?: EmbedSurface;
}

export interface ResolvedEmbed {
  record: EmbedKeyRecord;
  parentOrigin: string;
  grant: string;
}

/** The loader passes `?o=<parent origin>`; `Referer` is the fallback. */
function resolveParentOrigin(claimed: string | undefined, referer: string | null): string | null {
  const fromClaim = claimed ? parseOrigin(claimed) : null;
  if (fromClaim) return serializeOrigin(fromClaim);
  const fromReferer = referer ? parseOrigin(referer) : null;
  return fromReferer ? serializeOrigin(fromReferer) : null;
}

/**
 * The resolved embed, or `null` when the document must not be served.
 *
 * Every refusal is the same `null` on purpose: callers answer with a bare 404,
 * so an unknown key and a wrong origin look identical from outside.
 */
export async function resolveEmbed({
  embedKey,
  claimedOrigin,
  headers,
  surface = "embed",
}: ResolveEmbedInput): Promise<ResolvedEmbed | null> {
  const record = await findEmbedKey(embedKey);
  if (!record) return null;

  // Opened in a tab rather than embedded. A public key pasted into an address
  // bar would otherwise load a working call that someone pays for.
  if (!mayBeFramed(headers)) return null;

  const selfOrigin = originFromHeaders(headers) ?? undefined;

  // Opened directly rather than framed: treat our own origin as the parent, so
  // the route is debuggable in a browser tab.
  const parentOrigin = resolveParentOrigin(claimedOrigin, headers.get("referer")) ?? selfOrigin;
  if (!parentOrigin) return null;

  // Belt to the proxy's braces. A mismatch here means the claim and the
  // allowlist disagree, and the claim loses.
  if (!embedOriginAllowed(record, parentOrigin)) {
    // "404" on its own has cost real debugging time, and
    // http://localhost:5500 and http://127.0.0.1:5500 are different origins.
    console.warn(
      `[${surface}] ${record.key} refused "${parentOrigin}": allowed are ` +
        `${record.allowedOrigins.join(", ") || "(none)"}`,
    );
    return null;
  }

  const grant = signGrant({ embedKey: record.key, parentOrigin }, getGrantSecret());
  return { record, parentOrigin, grant };
}

import { prisma } from "@/lib/db";
import { originAllowed } from "./originMatch";

/**
 * The embed key registry, read from the database.
 *
 * Embed keys are *public* — they ship in the customer's page source. They say
 * who an embed claims to be; the origin allowlist is what makes the claim
 * worth anything.
 *
 * Cached briefly rather than per request: the key is looked up on the embed
 * document, on every session mint and on every footprint batch, and those are
 * the same handful of rows. The TTL is also why adding or disabling a key now
 * takes effect on its own — within thirty seconds — instead of needing a
 * restart, which is what the file-backed version demanded.
 */

const CACHE_TTL_MS = 30_000;

export interface EmbedKeyRecord {
  key: string;
  name: string;
  enabled: boolean;
  avatarId: string;
  allowedOrigins: string[];
  dynamicVariables?: Record<string, string>;
  /** Its ElevenLabs agent; when absent, ELEVENLABS_AGENT_ID. */
  agentId?: string;
  /** When the key stops working. Null means never. */
  expiresAt: Date | null;
  /** Calls allowed at once. Null means no limit. */
  maxConcurrentSessions: number | null;
}

interface Cache {
  loadedAt: number;
  byKey: Map<string, EmbedKeyRecord>;
}

let cache: Cache | null = null;
let inFlight: Promise<Cache> | null = null;

function toRecord(row: {
  key: string;
  name: string;
  enabled: boolean;
  avatarId: string;
  allowedOrigins: string[];
  dynamicVariables: unknown;
  agentId?: string | null;
  expiresAt: Date | null;
  maxConcurrentSessions: number | null;
}): EmbedKeyRecord {
  const variables =
    row.dynamicVariables && typeof row.dynamicVariables === "object"
      ? (row.dynamicVariables as Record<string, string>)
      : undefined;

  return {
    key: row.key,
    name: row.name,
    enabled: row.enabled,
    avatarId: row.avatarId,
    allowedOrigins: row.allowedOrigins,
    ...(variables ? { dynamicVariables: variables } : {}),
    ...(row.agentId ? { agentId: row.agentId } : {}),
    expiresAt: row.expiresAt,
    maxConcurrentSessions: row.maxConcurrentSessions,
  };
}

async function load(): Promise<Cache> {
  const rows = await prisma.embedKey.findMany({ where: { enabled: true } });

  const byKey = new Map<string, EmbedKeyRecord>();
  for (const row of rows) byKey.set(row.key, toRecord(row));

  return { loadedAt: Date.now(), byKey };
}

async function getCache(): Promise<Cache> {
  if (cache && Date.now() - cache.loadedAt < CACHE_TTL_MS) return cache;

  // Concurrent requests share one refresh rather than each opening their own.
  inFlight ??= load()
    .then((fresh) => {
      cache = fresh;
      return fresh;
    })
    .finally(() => {
      inFlight = null;
    });

  try {
    return await inFlight;
  } catch (error) {
    // A database blip should not take embedding down with it: serve the stale
    // cache if we have one, and fail closed only when we have nothing.
    console.error("[embed] could not load the key registry:", error);
    if (cache) return cache;
    // Nothing cached and nothing to read: no key is usable, so nothing can
    // embed. Failing closed is the only safe direction.
    return { loadedAt: 0, byKey: new Map() };
  }
}

/** True when the key has passed its expiry date. */
export function hasExpired(record: EmbedKeyRecord, now: number = Date.now()): boolean {
  return record.expiresAt !== null && record.expiresAt.getTime() <= now;
}

/** The record for a usable key, or `null` for unknown, disabled or expired. */
export async function findEmbedKey(key: string | undefined | null): Promise<EmbedKeyRecord | null> {
  if (!key) return null;
  const { byKey } = await getCache();
  const record = byKey.get(key);
  if (!record || !record.enabled) return null;
  // Checked here rather than in the query: a key cached a moment before its
  // expiry must not keep working until the cache happens to refresh.
  if (hasExpired(record)) return null;
  return record;
}

/**
 * Whether `origin` may embed `record`.
 *
 * There is no longer a first-party exception: this service is only reachable
 * through an embed, by a key, from an origin that key names.
 */
export function embedOriginAllowed(record: EmbedKeyRecord, origin: string): boolean {
  return originAllowed(origin, record.allowedOrigins);
}

/** Test helper, and what a key change calls to take effect immediately. */
export function resetRegistryCache(): void {
  cache = null;
  inFlight = null;
}
